/**
 * محرك الرسائل المخفية — الواجهة العامة.
 *
 *   hide(cover, secret, { password })  → نص يبدو مطابقاً لـ cover ويحمل secret
 *   reveal(text, password?)            → حالة الكشف
 *   inspect(text)                      → فحص سريع متزامن بلا فك تشفير
 *
 * المواصفات الكاملة للصيغة في docs/format.md (لنقل المحرك لتطبيق iOS لاحقاً).
 */

import { findCarrierIndex, locate, visibleLength } from './carrier'
import { CodecError, decodeContent, encodeContent } from './codec'
import { IV_LEN, SALT_LEN, TAG_LEN, decrypt, deriveKey, encrypt, randomBytes } from './crypto'
import { buildFrame, makeHeader } from './frame'
import { bytesToSelectors } from './selectors'

export { visibleLength } from './carrier'

/** النص الظاهر حين يُترك فارغاً: نقطة واحدة. */
export const DEFAULT_COVER = '.'

/** حد أعلى لطول الجزء المخفي (وحدات UTF-16) — بعيد عن حد واتساب (65,536). */
export const MAX_HIDDEN_UNITS = 30_000

export type HideErrorCode = 'empty-secret' | 'empty-password' | 'too-long'

export class HideError extends Error {
  constructor(readonly code: HideErrorCode) {
    super(code)
  }
}

export interface HideOptions {
  password?: string
  /** يمكن تمريره لإعادة استخدام المفتاح المشتق أثناء الكتابة (أسرع). يُولَّد عشوائياً إن لم يُمرَّر. */
  salt?: Uint8Array
}

export async function hide(cover: string, secret: string, options: HideOptions = {}): Promise<string> {
  if (secret.length === 0) throw new HideError('empty-secret')
  const { password } = options
  if (password !== undefined && password.length === 0) throw new HideError('empty-password')

  const content = await encodeContent(secret)
  const encrypted = password !== undefined
  const header = makeHeader(encrypted)
  let body = content
  if (encrypted) {
    const salt = options.salt ?? randomBytes(SALT_LEN)
    const iv = randomBytes(IV_LEN)
    const key = await deriveKey(password, salt)
    const ct = await encrypt(key, iv, content, header)
    body = new Uint8Array(SALT_LEN + IV_LEN + ct.length)
    body.set(salt, 0)
    body.set(iv, SALT_LEN)
    body.set(ct, SALT_LEN + IV_LEN)
  }
  const payload = bytesToSelectors(buildFrame(header, body))
  if (payload.length > MAX_HIDDEN_UNITS) throw new HideError('too-long')

  let base = locate(cover).visible // لو كان النص يحمل رسالة سابقة، نستبدلها
  if (base.trim().length === 0) base = DEFAULT_COVER
  let at = findCarrierIndex(base)
  if (at === null) {
    // كل الكلمات روابط أو إشارات: نضيف نقطة مستقلة تحملها.
    base = base.trimEnd() + ' ' + DEFAULT_COVER
    at = base.length
  }
  return base.slice(0, at) + payload + base.slice(at)
}

export type RevealResult =
  | { status: 'none'; visible: string }
  | { status: 'damaged'; visible: string }
  | { status: 'locked'; visible: string }
  | { status: 'wrong-password'; visible: string }
  | { status: 'ok'; visible: string; secret: string; locked: boolean }

export type InspectStatus = 'none' | 'damaged' | 'locked' | 'open'

/** فحص متزامن: هل في النص رسالة؟ مقفلة؟ متضررة؟ */
export function inspect(text: string): { status: InspectStatus; visible: string } {
  const { visible, frame, damaged } = locate(text)
  if (frame) return { status: frame.encrypted ? 'locked' : 'open', visible }
  return { status: damaged ? 'damaged' : 'none', visible }
}

export async function reveal(text: string, password?: string): Promise<RevealResult> {
  const { visible, frame, damaged } = locate(text)
  if (!frame) return { status: damaged ? 'damaged' : 'none', visible }

  let content = frame.body
  if (frame.encrypted) {
    if (frame.body.length < SALT_LEN + IV_LEN + TAG_LEN + 1) return { status: 'damaged', visible }
    if (!password) return { status: 'locked', visible }
    const salt = frame.body.subarray(0, SALT_LEN)
    const iv = frame.body.subarray(SALT_LEN, SALT_LEN + IV_LEN)
    const ct = frame.body.subarray(SALT_LEN + IV_LEN)
    try {
      content = await decrypt(await deriveKey(password, salt), iv, ct, frame.header)
    } catch {
      // البصمة سليمة، فالبيانات وصلت كاملة: الخطأ في كلمة السر.
      return { status: 'wrong-password', visible }
    }
  }
  try {
    return { status: 'ok', visible, secret: await decodeContent(content), locked: frame.encrypted }
  } catch (e) {
    if (e instanceof CodecError) return { status: 'damaged', visible }
    throw e
  }
}

/** يعيد النص بدون الرسالة المخفية. */
export const visibleText = (text: string) => locate(text).visible

/** مقاييس للعرض: الطول كما تعدّه التطبيقات (UTF-16) والطول كما يراه الإنسان. */
export function measure(text: string) {
  return { units: text.length, visible: visibleLength(text) }
}
