import { useRef, useState, type FormEvent } from 'react'
import { ClipboardPaste, Copy, Info, KeyRound, RotateCcw, SearchX, ShieldCheck, TriangleAlert } from 'lucide-react'
import { inspect, reveal, type RevealResult } from '../engine'
import { copyText, readClipboard } from '../lib/clipboard'
import { Button, Card, Hint, Notice, PasswordInput, TextArea } from './ui'

type View =
  | { kind: 'idle' }
  | { kind: 'clipboard-empty' }
  | { kind: 'clipboard-denied' }
  | RevealResult

export function RevealPanel({ onToast }: { onToast: (msg: string) => void }) {
  const [input, setInput] = useState('')
  const [view, setView] = useState<View>({ kind: 'idle' })
  const [password, setPassword] = useState('')
  const [opening, setOpening] = useState(false)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const seq = useRef(0)
  const status = 'status' in view ? view.status : null

  async function analyze(text: string) {
    const id = ++seq.current
    setPassword('')
    if (!text.trim()) {
      setView({ kind: 'idle' })
      return
    }
    // الفحص المتزامن يكفي لكل الحالات عدا فك الرسالة المفتوحة.
    const quick = inspect(text)
    const next: View = quick.status === 'open' ? await reveal(text) : { status: quick.status, visible: quick.visible }
    if (id === seq.current) setView(next)
  }

  async function onPaste() {
    const r = await readClipboard()
    if (!r.ok) {
      setView({ kind: 'clipboard-denied' })
      inputRef.current?.focus()
      return
    }
    if (!r.text.trim()) {
      setView({ kind: 'clipboard-empty' })
      return
    }
    setInput(r.text)
    await analyze(r.text)
  }

  async function onUnlock(e: FormEvent) {
    e.preventDefault()
    if (!password || opening) return
    setOpening(true)
    const id = ++seq.current
    try {
      const next = await reveal(input, password)
      if (id === seq.current) setView(next)
    } finally {
      setOpening(false)
    }
  }

  function reset() {
    seq.current++
    setInput('')
    setPassword('')
    setView({ kind: 'idle' })
  }

  return (
    <div className="space-y-3">
      <Button icon={ClipboardPaste} onClick={onPaste} className="w-full min-h-14 text-lg">
        الصق واكشف
      </Button>

      <Card>
        <label htmlFor="reveal-input" className="mb-2 block text-sm font-semibold">
          أو الصق الرسالة هنا
        </label>
        <TextArea
          ref={inputRef}
          id="reveal-input"
          rows={2}
          value={input}
          onChange={(e) => {
            setInput(e.target.value)
            void analyze(e.target.value)
          }}
          placeholder="الصق الرسالة التي وصلتك…"
          className="min-h-20"
        />
      </Card>

      <div aria-live="polite" className="space-y-3">
        {'kind' in view && view.kind === 'idle' && (
          <Notice icon={Info} tone="info" title="كيف أكشف رسالة؟">
            اضغط مطولاً على الرسالة في المحادثة ← نسخ، ثم ارجع هنا واضغط «الصق واكشف».
          </Notice>
        )}

        {'kind' in view && view.kind === 'clipboard-empty' && (
          <Notice icon={Info} tone="info" title="الحافظة فارغة">
            انسخ الرسالة من المحادثة أولاً.
          </Notice>
        )}

        {'kind' in view && view.kind === 'clipboard-denied' && (
          <Notice icon={Info} tone="info" title="لم يُسمح بقراءة الحافظة">
            الصق الرسالة في الحقل أعلاه وسيكشفها تلقائياً.
          </Notice>
        )}

        {status === 'none' && (
          <Notice icon={SearchX} tone="info" title="لا توجد رسالة مخفية في هذا النص">
            إن كنت تتوقع واحدة، فربما حذفها التطبيق الذي وصلت عبره. اطلب إرسالها عبر تطبيق آخر.
          </Notice>
        )}

        {status === 'damaged' && (
          <Notice icon={TriangleAlert} tone="warn" title="الرسالة المخفية تضررت في الطريق">
            وصل جزء منها فقط؛ بعض التطبيقات تحذف أحرفاً غير مرئية أو تقصّ الرسائل. تأكد أنك نسخت الرسالة كاملة، أو
            اطلب إرسالها عبر تطبيق آخر.
          </Notice>
        )}

        {(status === 'locked' || status === 'wrong-password') && (
          <Card>
            <form onSubmit={onUnlock}>
              <div className="mb-3 flex items-center gap-2">
                <KeyRound size={20} className="text-accent" aria-hidden />
                <p className="font-semibold">الرسالة مقفلة بكلمة سر</p>
              </div>
              <PasswordInput
                id="reveal-password"
                value={password}
                onChange={setPassword}
                placeholder="كلمة السر"
                autoFocus
                invalid={status === 'wrong-password'}
              />
              {status === 'wrong-password' && <Hint tone="danger">كلمة السر غير صحيحة.</Hint>}
              <Button type="submit" disabled={!password || opening} className="mt-3 w-full">
                {opening ? 'يفتح…' : 'افتح'}
              </Button>
            </form>
          </Card>
        )}

        {status === 'ok' && 'secret' in view && (
          <Card className="border-accent/40">
            <div className="mb-3 flex items-center gap-2 text-accent">
              <ShieldCheck size={20} aria-hidden />
              <p className="font-semibold">الرسالة المخفية{view.locked ? ' (كانت مقفلة)' : ''}</p>
            </div>
            <p
              dir="auto"
              className="select-text whitespace-pre-wrap break-words rounded-xl bg-accent-soft p-3.5 text-lg leading-relaxed"
              style={{ animation: 'fade-in .3s' }}
            >
              {view.secret}
            </p>
            <div className="mt-3 flex gap-2">
              <Button
                icon={Copy}
                variant="secondary"
                className="flex-1"
                onClick={async () => onToast((await copyText(view.secret)) ? 'نُسخت الرسالة ✓' : 'تعذّر النسخ')}
              >
                نسخ
              </Button>
              <Button icon={RotateCcw} variant="secondary" className="flex-1" onClick={reset}>
                مسح
              </Button>
            </div>
          </Card>
        )}

        {status && status !== 'none' && 'visible' in view && view.visible.trim() && (
          <p className="px-1 text-[13px] text-muted">
            النص الظاهر: <span dir="auto" className="line-clamp-2 inline">«{view.visible}»</span>
          </p>
        )}
      </div>
    </div>
  )
}
