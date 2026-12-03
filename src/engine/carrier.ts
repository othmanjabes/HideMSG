/**
 * أين نلصق الرسالة المخفية؟ وكيف نجدها؟
 *
 * نلصقها بعد آخر حرف «آمن» في النص، فتصبح جزءاً من ذلك الحرف.
 * نتجنب:
 * - الروابط والإيميلات والإشارات (@) والهاشتاغ (#): التطبيقات تحوّلها لروابط، وقد
 *   تبتلع المحدّدات المخفية داخل الرابط فينكسر.
 * - الرموز الصينية/اليابانية: لها أشكال بديلة مسجّلة (IVS) على نفس نطاق محدّداتنا.
 * - المسافات وفواصل الأسطر: محدّد بعد مسافة قد يُعرض كدائرة منقطة ◌ في بعض الأنظمة.
 */

import { findSelectorRuns } from './selectors'
import { looksLikeHeader, parseFrame, type Frame } from './frame'

interface Grapheme {
  index: number
  segment: string
}

const segmenter =
  typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null

export function graphemes(text: string): Grapheme[] {
  if (segmenter) return Array.from(segmenter.segment(text), (s) => ({ index: s.index, segment: s.segment }))
  // احتياط للمتصفحات القديمة جداً: كل نقطة رمزية حرف.
  const out: Grapheme[] = []
  let i = 0
  for (const ch of text) {
    out.push({ index: i, segment: ch })
    i += ch.length
  }
  return out
}

/** عدد الحروف كما يراها المستخدم (وكما يتحرك المؤشر). */
export const visibleLength = (text: string) => graphemes(text).length

const SPACE = /^[\s\p{Cc}\p{Zl}\p{Zp}]+$/u
const UNSAFE_BASE = /^\p{Ideographic}/u
const LINKISH = /[@#]|^[a-z][a-z0-9+.-]*:\/\/|^(?:mailto|tel|sms|whatsapp):|^www\.|\.[a-z]{2,}(?:[/:?#]|$)/i

/** موضع لصق الرسالة (بوحدات UTF-16)، أو null إن لم يوجد حرف آمن. */
export function findCarrierIndex(cover: string): number | null {
  const gs = graphemes(cover)
  // نجمع الكلمات: تسلسلات متتالية من حروف غير المسافات.
  const words: Grapheme[][] = []
  let current: Grapheme[] = []
  for (const g of gs) {
    if (SPACE.test(g.segment)) {
      if (current.length) words.push(current)
      current = []
    } else current.push(g)
  }
  if (current.length) words.push(current)

  for (let w = words.length - 1; w >= 0; w--) {
    const word = words[w]
    if (LINKISH.test(word.map((g) => g.segment).join(''))) continue
    for (let k = word.length - 1; k >= 0; k--) {
      const g = word[k]
      if (!UNSAFE_BASE.test(g.segment)) return g.index + g.segment.length
    }
  }
  return null
}

export interface Located {
  /** النص بعد إزالة رسائلنا المخفية منه (المحدّدات الأخرى مثل FE0F للإيموجي تبقى). */
  visible: string
  /** أول إطار سليم وُجد. */
  frame: Frame | null
  /** وُجدت بداية إطار لكن البصمة لا تتطابق: حُذف أو بُتر شيء أثناء النقل. */
  damaged: boolean
}

export function locate(text: string): Located {
  let frame: Frame | null = null
  let damaged = false
  const cuts: Array<[number, number]> = []
  for (const run of findSelectorRuns(text)) {
    for (let i = 0; i < run.bytes.length; i++) {
      if (!looksLikeHeader(run.bytes, i)) continue
      cuts.push([run.offsets[i], run.end])
      const parsed = parseFrame(run.bytes.subarray(i))
      if (parsed.ok) frame ??= parsed.frame
      else damaged = true
      break
    }
  }
  let visible = text
  for (let c = cuts.length - 1; c >= 0; c--) visible = visible.slice(0, cuts[c][0]) + visible.slice(cuts[c][1])
  return { visible, frame, damaged: frame === null && damaged }
}
