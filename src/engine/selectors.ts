/**
 * محدّدات التنويع (Variation Selectors) — حامل البيانات غير المرئي.
 *
 * يونيكود يحتوي 256 محدّداً بالضبط:
 *   VS1–VS16   : U+FE00  … U+FE0F   (16)
 *   VS17–VS256 : U+E0100 … U+E01EF  (240)
 * لذلك كل بايت (0–255) يقابله محدّد واحد.
 *
 * لماذا هي وليس الأحرف ذات العرض الصفري (ZWSP/ZWNJ…)؟
 * - تصنيفها في قواعد تقطيع الحروف (UAX #29) هو Extend، فتلتصق بالحرف الذي قبلها
 *   وتصبح جزءاً منه: المؤشر يقفز فوقها بضغطة واحدة، وحذف الحرف يحذفها معه.
 * - نوع اتصالها العربي Transparent، فلا تكسر اتصال الحروف (بعكس ZWNJ).
 * - لا تُرسم ولا تأخذ عرضاً حين لا يكون للحرف الحامل شكل بديل مسجّل.
 */

export const byteToSelector = (b: number): string =>
  String.fromCodePoint(b < 16 ? 0xfe00 + b : 0xe0100 + (b - 16))

export function selectorToByte(cp: number): number | null {
  if (cp >= 0xfe00 && cp <= 0xfe0f) return cp - 0xfe00
  if (cp >= 0xe0100 && cp <= 0xe01ef) return cp - 0xe0100 + 16
  return null
}

export function bytesToSelectors(bytes: Uint8Array): string {
  let s = ''
  for (const b of bytes) s += byteToSelector(b)
  return s
}

/** سلسلة متصلة من المحدّدات داخل النص. */
export interface SelectorRun {
  /** موضع أول محدّد في النص (بوحدات UTF-16). */
  start: number
  /** الموضع بعد آخر محدّد. */
  end: number
  /** البايت الذي يمثله كل محدّد. */
  bytes: Uint8Array
  /** موضع كل بايت في النص، للقصّ الدقيق. */
  offsets: number[]
}

export function findSelectorRuns(text: string): SelectorRun[] {
  const runs: SelectorRun[] = []
  let i = 0
  while (i < text.length) {
    const cp = text.codePointAt(i)!
    if (selectorToByte(cp) === null) {
      i += cp > 0xffff ? 2 : 1
      continue
    }
    const start = i
    const bytes: number[] = []
    const offsets: number[] = []
    while (i < text.length) {
      const c = text.codePointAt(i)!
      const v = selectorToByte(c)
      if (v === null) break
      bytes.push(v)
      offsets.push(i)
      i += c > 0xffff ? 2 : 1
    }
    runs.push({ start, end: i, bytes: Uint8Array.from(bytes), offsets })
  }
  return runs
}

/** يحذف كل محدّدات التنويع من النص (للمقارنة والاختبار فقط؛ يحذف أيضاً FE0F الخاص بالإيموجي). */
export const stripAllSelectors = (text: string): string =>
  text.replace(/[︀-️]|\uDB40[\uDD00-\uDDEF]/g, '')
