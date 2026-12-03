/**
 * القفل بكلمة سر: AES-256-GCM من مكتبة التشفير المدمجة في المتصفح (WebCrypto).
 * المفتاح مشتق من كلمة السر بـ PBKDF2-SHA256 (600,000 تكرار — توصية OWASP 2023)
 * فيصبح تخمين كلمة السر بطيئاً ومكلفاً.
 */

export const SALT_LEN = 16
export const IV_LEN = 12
export const TAG_LEN = 16
export const PBKDF2_ITERATIONS = 600_000

const subtle = () => globalThis.crypto.subtle
type Bytes = Uint8Array<ArrayBuffer>
const bytes = (b: Uint8Array) => b as Bytes

export const randomBytes = (n: number): Uint8Array => globalThis.crypto.getRandomValues(new Uint8Array(n))

/** اشتقاق المفتاح مكلف عمداً (~نصف ثانية على الجوال)، فنحفظ آخر النتائج. */
const keyCache = new Map<string, Promise<CryptoKey>>()
const MAX_CACHED_KEYS = 8

function cacheId(password: string, salt: Uint8Array): string {
  let hex = ''
  for (const b of salt) hex += b.toString(16).padStart(2, '0')
  return hex + '\u0000' + password
}

export function deriveKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
  const normalized = password.normalize('NFC')
  const id = cacheId(normalized, salt)
  const hit = keyCache.get(id)
  if (hit) return hit
  const p = (async () => {
    const base = await subtle().importKey('raw', bytes(new TextEncoder().encode(normalized)), 'PBKDF2', false, [
      'deriveKey',
    ])
    return subtle().deriveKey(
      { name: 'PBKDF2', hash: 'SHA-256', salt: bytes(salt), iterations: PBKDF2_ITERATIONS },
      base,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt'],
    )
  })()
  keyCache.set(id, p)
  p.catch(() => keyCache.delete(id))
  if (keyCache.size > MAX_CACHED_KEYS) keyCache.delete(keyCache.keys().next().value!)
  return p
}

export async function encrypt(key: CryptoKey, iv: Uint8Array, plain: Uint8Array, aad: Uint8Array) {
  const ct = await subtle().encrypt(
    { name: 'AES-GCM', iv: bytes(iv), additionalData: bytes(aad), tagLength: TAG_LEN * 8 },
    key,
    bytes(plain),
  )
  return new Uint8Array(ct)
}

/** يرمي خطأً إذا كانت كلمة السر خاطئة (وسم GCM لا يتطابق). */
export async function decrypt(key: CryptoKey, iv: Uint8Array, cipher: Uint8Array, aad: Uint8Array) {
  const pt = await subtle().decrypt(
    { name: 'AES-GCM', iv: bytes(iv), additionalData: bytes(aad), tagLength: TAG_LEN * 8 },
    key,
    bytes(cipher),
  )
  return new Uint8Array(pt)
}
