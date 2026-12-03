import { describe, expect, it } from 'vitest'
import { HideError, hide, inspect, reveal, visibleText, visibleLength } from './index'
import { findSelectorRuns, stripAllSelectors } from './selectors'
import { encodeContent, decodeContent, CODEC_ARABIC, CODEC_DEFLATE } from './codec'
import { findCarrierIndex } from './carrier'

const COVER = 'تمام، نشوفك بكرا إن شاء الله.'
const SECRET = 'الاجتماع الساعة ٩ عند الباب الخلفي، لا تخبر أحداً'

/** يحذف المحدّد رقم n من الرسالة المخفية (محاكاة تطبيق أتلف جزءاً منها). */
function dropSelector(text: string, n: number): string {
  const run = findSelectorRuns(text).at(-1)!
  const at = run.offsets[n]
  const size = text.codePointAt(at)! > 0xffff ? 2 : 1
  return text.slice(0, at) + text.slice(at + size)
}

describe('الإخفاء والكشف', () => {
  it('يكشف الرسالة كما هي', async () => {
    const out = await hide(COVER, SECRET)
    expect(await reveal(out)).toEqual({ status: 'ok', visible: COVER, secret: SECRET, locked: false })
  })

  it('لا يغيّر النص الظاهر: نفس الحروف ونفس عددها كما يراه النظام', async () => {
    const out = await hide(COVER, SECRET)
    expect(stripAllSelectors(out)).toBe(COVER)
    expect(visibleLength(out)).toBe(visibleLength(COVER))
    expect(visibleText(out)).toBe(COVER)
  })

  it('يلصق الرسالة بنهاية كلمة، لا بين حرفين عربيين متصلين', async () => {
    for (const cover of [COVER, 'مرحبا', 'مرحبا يا صديقي', 'سطر أول\nسطر ثانٍ\n']) {
      const out = await hide(cover, 'x')
      const run = findSelectorRuns(out).at(-1)!
      const next = out.slice(run.end, run.end + 1)
      expect(next === '' || /\s/.test(next)).toBe(true)
    }
  })

  it('النص الفارغ يصبح نقطة تحمل الرسالة', async () => {
    const out = await hide('', 'سر')
    expect(stripAllSelectors(out)).toBe('.')
    expect(visibleLength(out)).toBe(1)
    expect((await reveal(out)).status).toBe('ok')
  })

  it('يتجنب الروابط والإشارات والهاشتاغ', async () => {
    const out = await hide('شوف هذا https://example.com/page', 'سر')
    expect(stripAllSelectors(out)).toBe('شوف هذا https://example.com/page')
    expect(out.startsWith('شوف هذا')).toBe(true)
    expect(out.endsWith(' https://example.com/page')).toBe(true)
    expect(findCarrierIndex('مرحبا @ahmad #tag')).toBe('مرحبا'.length)
  })

  it('إن كان النص كله روابط يضيف نقطة مستقلة', async () => {
    const out = await hide('https://example.com', 'سر')
    expect(stripAllSelectors(out)).toBe('https://example.com .')
    expect((await reveal(out)).status).toBe('ok')
  })

  it('يتجنب الرموز الصينية ويحافظ على شكل الإيموجي', async () => {
    expect(findCarrierIndex('ok 好')).toBe(2)
    const out = await hide('تمام ❤️', 'سر')
    // FE0F الخاص بالقلب يبقى ملاصقاً له، والرسالة بعده
    expect(out.startsWith('تمام ❤️')).toBe(true)
    expect(visibleText(out)).toBe('تمام ❤️')
    expect((await reveal(out)).status).toBe('ok')
  })

  it('يستبدل رسالة سابقة بدل أن يكدّس رسالتين', async () => {
    const once = await hide(COVER, 'الأولى')
    const twice = await hide(once, 'الثانية')
    expect(findSelectorRuns(twice)).toHaveLength(1)
    expect(await reveal(twice)).toMatchObject({ status: 'ok', secret: 'الثانية' })
  })

  it('يدعم الإنجليزية والإيموجي والفارسية وأسطراً متعددة', async () => {
    for (const secret of ['Meet at 9 🙂', 'سلام، چطوری؟ یک', 'سطر\nسطر آخر\n\tمسافة', '٠١٢٣٤٥٦٧٨٩ ـــ ؟؛،']) {
      const out = await hide('ok', secret)
      expect(await reveal(out)).toMatchObject({ status: 'ok', secret })
    }
  })

  it('يرفض الرسالة السرية الفارغة والطويلة جداً', async () => {
    await expect(hide(COVER, '')).rejects.toThrow(HideError)
    const random = Array.from({ length: 20_000 }, () => String.fromCharCode(0x4e00 + Math.floor(Math.random() * 20000))).join('')
    await expect(hide(COVER, random)).rejects.toMatchObject({ code: 'too-long' })
  })
})

describe('النص العادي', () => {
  it('لا يجد رسالة في نص عادي أو إيموجي عادي', async () => {
    for (const text of ['', COVER, 'تمام ❤️ 👍🏽 👨‍👩‍👧', '葛\u{E0100}']) {
      expect((await reveal(text)).status).toBe('none')
      expect(inspect(text).status).toBe('none')
    }
  })
})

describe('القفل بكلمة سر', () => {
  it('مقفلة بدون كلمة سر، ترفض الخاطئة، وتفتح بالصحيحة', async () => {
    const out = await hide(COVER, SECRET, { password: 'كلمة-سر 123' })
    expect(inspect(out).status).toBe('locked')
    expect((await reveal(out)).status).toBe('locked')
    expect((await reveal(out, 'خطأ')).status).toBe('wrong-password')
    expect(await reveal(out, 'كلمة-سر 123')).toEqual({ status: 'ok', visible: COVER, secret: SECRET, locked: true })
  })

  it('الرسالة المشفّرة لا تحتوي النص الأصلي ولا تكشف ترميزه', async () => {
    const a = await hide(COVER, 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', { password: 'p' })
    const bytes = findSelectorRuns(a)[0].bytes
    expect(new TextDecoder('latin1').decode(bytes).includes('aaaa')).toBe(false)
    // رسالتان بنفس النص وكلمة السر تختلفان (IV عشوائي)
    const b = await hide(COVER, 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', { password: 'p' })
    expect(a).not.toBe(b)
  })

  it('يرفض كلمة سر فارغة', async () => {
    await expect(hide(COVER, SECRET, { password: '' })).rejects.toMatchObject({ code: 'empty-password' })
  })
})

describe('كشف التلف أثناء النقل', () => {
  it('حذف محدّد من المنتصف', async () => {
    const out = await hide(COVER, SECRET)
    const broken = dropSelector(out, 10)
    expect((await reveal(broken)).status).toBe('damaged')
    expect(inspect(broken).status).toBe('damaged')
    expect(visibleText(broken)).toBe(COVER)
  })

  it('بتر نهاية الرسالة المخفية', async () => {
    const out = await hide(COVER, SECRET)
    const run = findSelectorRuns(out)[0]
    const cut = out.slice(0, run.offsets[run.offsets.length - 3]) + out.slice(run.end)
    expect((await reveal(cut)).status).toBe('damaged')
  })

  it('تلف رسالة مقفلة يُبلَّغ كتلف، لا ككلمة سر خاطئة', async () => {
    const out = await hide(COVER, SECRET, { password: 'p' })
    expect((await reveal(dropSelector(out, 20), 'p')).status).toBe('damaged')
  })

  it('حذف كل المحدّدات يعيد النص الأصلي بلا رسالة', async () => {
    const out = await hide(COVER, SECRET)
    expect((await reveal(stripAllSelectors(out))).status).toBe('none')
  })
})

describe('الترميز المضغوط', () => {
  it('العربية تأخذ بايتاً لكل حرف بدل بايتين', async () => {
    const content = await encodeContent(SECRET)
    expect(content[0] & CODEC_ARABIC).toBe(CODEC_ARABIC)
    expect(content.length).toBeLessThan(new TextEncoder().encode(SECRET).length * 0.6)
  })

  it('النص المتكرر يُضغط ويُفك بدقة', async () => {
    const text = 'نعم '.repeat(200)
    const content = await encodeContent(text)
    expect(content[0] & CODEC_DEFLATE).toBe(CODEC_DEFLATE)
    expect(content.length).toBeLessThan(50)
    expect(await decodeContent(content)).toBe(text)
  })

  it('الطول المخفي معقول لرسالة عادية', async () => {
    const out = await hide(COVER, SECRET)
    // 49 حرفاً عربياً → ~50 بايت + 7 للإطار، كل بايت = وحدتا UTF-16
    expect(out.length - COVER.length).toBeLessThan(130)
  })
})
