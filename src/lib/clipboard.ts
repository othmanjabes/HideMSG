/** النسخ واللصق مع بديل للمتصفحات التي لا تدعم واجهة الحافظة الحديثة. */

export async function copyText(text: string): Promise<boolean> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // نجرب الطريقة القديمة
    }
  }
  return legacyCopy(text)
}

function legacyCopy(text: string): boolean {
  const ta = document.createElement('textarea')
  ta.value = text
  ta.setAttribute('readonly', '')
  ta.style.cssText = 'position:fixed;top:0;opacity:0;pointer-events:none'
  document.body.appendChild(ta)
  ta.select()
  ta.setSelectionRange(0, text.length)
  let ok = false
  try {
    ok = document.execCommand('copy')
  } catch {
    ok = false
  }
  ta.remove()
  return ok
}

export type ReadResult = { ok: true; text: string } | { ok: false; reason: 'denied' | 'unsupported' }

export async function readClipboard(): Promise<ReadResult> {
  if (!navigator.clipboard?.readText) return { ok: false, reason: 'unsupported' }
  try {
    return { ok: true, text: await navigator.clipboard.readText() }
  } catch {
    return { ok: false, reason: 'denied' }
  }
}
