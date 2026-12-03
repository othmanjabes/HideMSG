/**
 * إطار الرسالة المخفية (الإصدار 1):
 *
 *   MAGIC | VERFLAGS | BODY … | CRC32 (4 بايت، big-endian)
 *
 *   MAGIC     0xD8 — علامة رسائلنا. قيمته ≥ 16 فيقابله محدّد من النطاق U+E0100+،
 *             وهذا مهم: أول محدّد بعد الحرف الحامل هو الوحيد الذي قد يغيّر شكله،
 *             ومحدّدات هذا النطاق لا تغيّر شكل أي حرف غير الرموز الصينية (التي نتجنبها).
 *   VERFLAGS  (الإصدار << 4) | الأعلام — bit0: مشفّرة
 *   BODY      غير مشفّرة: المحتوى (انظر codec.ts)
 *             مشفّرة:     SALT(16) | IV(12) | AES-GCM(المحتوى) مع الوسم(16)
 *   CRC32     على كل ما سبق؛ يكشف أي حذف أو بتر أثناء النقل.
 *
 * لا يوجد حقل طول: الإطار ينتهي بانتهاء سلسلة المحدّدات المتصلة.
 */

import { crc32 } from './crc32'

export const MAGIC = 0xd8
export const VERSION = 1
export const FLAG_ENCRYPTED = 0x01
const KNOWN_FLAGS = FLAG_ENCRYPTED

export const HEADER_LEN = 2
export const CRC_LEN = 4

export interface Frame {
  header: Uint8Array
  encrypted: boolean
  body: Uint8Array
}

export function makeHeader(encrypted: boolean): Uint8Array {
  return Uint8Array.of(MAGIC, (VERSION << 4) | (encrypted ? FLAG_ENCRYPTED : 0))
}

export function buildFrame(header: Uint8Array, body: Uint8Array): Uint8Array {
  const out = new Uint8Array(header.length + body.length + CRC_LEN)
  out.set(header, 0)
  out.set(body, header.length)
  const c = crc32(out.subarray(0, header.length + body.length))
  new DataView(out.buffer).setUint32(out.length - CRC_LEN, c, false)
  return out
}

/** هل يبدو هذا البايت والذي يليه بداية إطار من إطاراتنا؟ */
export function looksLikeHeader(bytes: Uint8Array, at: number): boolean {
  return bytes[at] === MAGIC && at + 1 < bytes.length && bytes[at + 1] >> 4 === VERSION
}

export type ParseResult = { ok: true; frame: Frame } | { ok: false }

/** `bytes` يبدأ من MAGIC وينتهي بنهاية سلسلة المحدّدات. */
export function parseFrame(bytes: Uint8Array): ParseResult {
  if (bytes.length < HEADER_LEN + 1 + CRC_LEN) return { ok: false }
  const flags = bytes[1] & 0x0f
  if (bytes[0] !== MAGIC || bytes[1] >> 4 !== VERSION || flags & ~KNOWN_FLAGS) return { ok: false }
  const end = bytes.length - CRC_LEN
  const expected = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(end, false)
  if (crc32(bytes.subarray(0, end)) !== expected) return { ok: false }
  return {
    ok: true,
    frame: {
      header: bytes.slice(0, HEADER_LEN),
      encrypted: (flags & FLAG_ENCRYPTED) !== 0,
      body: bytes.slice(HEADER_LEN, end),
    },
  }
}
