/**
 * تحويل الرسالة السرية إلى أقل عدد ممكن من البايتات، لأن كل بايت = محدّد مخفي
 * يطيل الرسالة كما تعدّها التطبيقات.
 *
 * المحتوى = [بايت أعلام الترميز][البيانات]
 *   bit0  مضغوط بـ deflate-raw
 *   bit1  ترميز عربي مضغوط: بايت لكل حرف بدل بايتين في UTF-8
 *         0x00–0x7F → ASCII كما هو
 *         0x80–0xFF → U+0600 … U+067F (الحروف، الحركات، الأرقام العربية، ، ؛ ؟ ـ)
 */

export const CODEC_DEFLATE = 0x01
export const CODEC_ARABIC = 0x02
const KNOWN_FLAGS = CODEC_DEFLATE | CODEC_ARABIC

/** أقصى حجم نص بعد فك الضغط — يمنع «قنبلة الضغط». */
const MAX_DECODED_BYTES = 256 * 1024

export class CodecError extends Error {}

function arabicCompact(text: string): Uint8Array | null {
  const out = new Uint8Array(text.length)
  let n = 0
  for (const ch of text) {
    const cp = ch.codePointAt(0)!
    if (cp < 0x80) out[n++] = cp
    else if (cp >= 0x600 && cp <= 0x67f) out[n++] = cp - 0x600 + 0x80
    else return null
  }
  return out.slice(0, n)
}

function arabicExpand(data: Uint8Array): string {
  let s = ''
  for (const b of data) s += String.fromCharCode(b < 0x80 ? b : 0x600 + (b - 0x80))
  return s
}

const hasStreams = () => typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined'

async function transform(
  data: Uint8Array,
  stream: CompressionStream | DecompressionStream,
  limit = Infinity,
): Promise<Uint8Array> {
  const writer = stream.writable.getWriter()
  // لا ننتظر الكتابة قبل القراءة حتى لا يتوقف التدفق عند امتلاء المخزن.
  writer.write(data as Uint8Array<ArrayBuffer>).catch(() => {})
  writer.close().catch(() => {})
  const reader = stream.readable.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.length
    if (size > limit) {
      await reader.cancel().catch(() => {})
      throw new CodecError('decoded content too large')
    }
    chunks.push(value)
  }
  const out = new Uint8Array(size)
  let o = 0
  for (const c of chunks) {
    out.set(c, o)
    o += c.length
  }
  return out
}

export async function encodeContent(text: string): Promise<Uint8Array> {
  const utf8 = new TextEncoder().encode(text)
  const compact = arabicCompact(text)
  let flags = 0
  let data: Uint8Array = utf8
  if (compact && compact.length < utf8.length) {
    flags = CODEC_ARABIC
    data = compact
  }
  if (hasStreams() && data.length > 24) {
    const deflated = await transform(data, new CompressionStream('deflate-raw'))
    if (deflated.length < data.length) {
      flags |= CODEC_DEFLATE
      data = deflated
    }
  }
  const out = new Uint8Array(data.length + 1)
  out[0] = flags
  out.set(data, 1)
  return out
}

export async function decodeContent(content: Uint8Array): Promise<string> {
  if (content.length < 1) throw new CodecError('empty content')
  const flags = content[0]
  if (flags & ~KNOWN_FLAGS) throw new CodecError('unknown codec flags')
  let data: Uint8Array = content.subarray(1)
  if (flags & CODEC_DEFLATE) {
    if (!hasStreams()) throw new CodecError('decompression unsupported')
    try {
      data = await transform(data, new DecompressionStream('deflate-raw'), MAX_DECODED_BYTES)
    } catch (e) {
      throw e instanceof CodecError ? e : new CodecError('bad deflate data')
    }
  }
  if (flags & CODEC_ARABIC) return arabicExpand(data)
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(data)
  } catch {
    throw new CodecError('invalid utf-8')
  }
}
