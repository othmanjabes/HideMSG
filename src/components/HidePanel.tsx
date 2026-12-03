import { useEffect, useMemo, useRef, useState } from 'react'
import { Copy, Lock, RotateCcw, Share2, TriangleAlert } from 'lucide-react'
import { DEFAULT_COVER, HideError, hide, measure, type HideErrorCode } from '../engine'
import { SALT_LEN, randomBytes } from '../engine/crypto'
import { copyText } from '../lib/clipboard'
import { Button, Card, FieldLabel, Hint, PasswordInput, Switch, TextArea } from './ui'

/** فوق هذا الطول نحذّر: بعض التطبيقات تقصّ الرسائل الطويلة أو تطويها. */
const LONG_WARNING_UNITS = 1000

const EMOJI_ONLY = /^[\p{Extended_Pictographic}\p{Emoji_Component}‍️\s]+$/u

const ERROR_TEXT: Record<HideErrorCode | 'unknown', string> = {
  'empty-secret': '',
  'empty-password': 'اكتب كلمة السر، أو أطفئ القفل.',
  'too-long': 'الرسالة السرية طويلة جداً. قصّرها قليلاً.',
  unknown: 'حدث خطأ غير متوقع أثناء التجهيز. جرّب مرة أخرى.',
}

type Result = { text: string } | { error: HideErrorCode | 'unknown' }

const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

export function HidePanel({ onToast }: { onToast: (msg: string) => void }) {
  const [cover, setCover] = useState('')
  const [secret, setSecret] = useState('')
  const [locked, setLocked] = useState(false)
  const [password, setPassword] = useState('')
  const [result, setResult] = useState<Result | null>(null)
  const [busy, setBusy] = useState(false)
  // ملح ثابت طوال الجلسة: نشتق المفتاح مرة واحدة لكل كلمة سر بدل كل حرف يُكتب.
  const salt = useMemo(() => randomBytes(SALT_LEN), [])
  const seq = useRef(0)

  // نجهّز الرسالة أثناء الكتابة، فتكون جاهزة لحظة الضغط على «نسخ»
  // (سفاري يرفض النسخ إن سبقته عملية طويلة بعد الضغط).
  useEffect(() => {
    const id = ++seq.current
    if (!secret) {
      setResult(null)
      setBusy(false)
      return
    }
    if (locked && !password) {
      setResult({ error: 'empty-password' })
      setBusy(false)
      return
    }
    setBusy(true)
    const timer = setTimeout(
      async () => {
        try {
          const text = await hide(cover, secret, locked ? { password, salt } : {})
          if (id === seq.current) setResult({ text })
        } catch (e) {
          if (id === seq.current) setResult({ error: e instanceof HideError ? e.code : 'unknown' })
        } finally {
          if (id === seq.current) setBusy(false)
        }
      },
      locked ? 350 : 120,
    )
    return () => clearTimeout(timer)
  }, [cover, secret, locked, password, salt])

  const ready = !busy && result !== null && 'text' in result ? result.text : null
  const stats = ready ? measure(ready) : null
  const error = result && 'error' in result ? ERROR_TEXT[result.error] : ''
  const shownCover = cover.trim() ? cover : DEFAULT_COVER
  const emojiOnly = cover.trim() !== '' && EMOJI_ONLY.test(cover)

  async function onCopy() {
    if (!ready) return
    onToast((await copyText(ready)) ? 'نُسخت ✓ الصقها في أي محادثة' : 'تعذّر النسخ. جرّب «مشاركة».')
  }

  async function onShare() {
    if (!ready) return
    try {
      await navigator.share({ text: ready })
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') onToast('تعذّرت المشاركة. استخدم «نسخ».')
    }
  }

  function reset() {
    setCover('')
    setSecret('')
    setPassword('')
    setLocked(false)
  }

  return (
    <div className="space-y-3">
      <Card>
        <FieldLabel htmlFor="cover">النص الظاهر</FieldLabel>
        <TextArea
          id="cover"
          rows={2}
          value={cover}
          onChange={(e) => setCover(e.target.value)}
          placeholder="تمام، نشوفك بكرا."
          className="min-h-20"
        />
        <Hint>هذا ما سيراه الجميع. اتركه فارغاً لتُرسل نقطة فقط.</Hint>
        {emojiOnly && (
          <Hint tone="warn">الرسائل المكوّنة من إيموجي فقط قد تظهر بحجم مختلف في بعض التطبيقات. أضف كلمة لتكون أأمن.</Hint>
        )}
      </Card>

      <Card>
        <FieldLabel htmlFor="secret">الرسالة السرية</FieldLabel>
        <TextArea
          id="secret"
          rows={3}
          value={secret}
          onChange={(e) => setSecret(e.target.value)}
          placeholder="ما تريد أن يقرأه صديقك وحده…"
          className="min-h-28"
        />
        <div className="mt-4 border-t border-line pt-4">
          <Switch checked={locked} onChange={setLocked}>
            <span className="inline-flex items-center gap-2">
              <Lock size={16} aria-hidden className="text-muted" />
              قفل بكلمة سر
            </span>
          </Switch>
          {locked && (
            <div className="mt-3" style={{ animation: 'fade-in .2s' }}>
              <PasswordInput
                id="hide-password"
                value={password}
                onChange={setPassword}
                placeholder="كلمة السر"
                autoComplete="new-password"
                autoFocus
              />
              <Hint>
                حتى لو اكتشف أحد أن في الرسالة شيئاً، لن يقرأه بدون كلمة السر. أعطها لصديقك بطريقة أخرى، لا في نفس المحادثة.
              </Hint>
            </div>
          )}
        </div>
      </Card>

      <Card>
        <p className="mb-3 text-sm font-semibold">هكذا ستظهر في المحادثة</p>
        <div className="flex">
          <div
            dir="auto"
            className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-ee-md bg-bubble px-3.5 py-2.5 leading-relaxed text-bubble-ink"
          >
            {ready ?? shownCover}
          </div>
        </div>
        <div className="mt-3 min-h-5 text-[13px] text-muted" aria-live="polite">
          {!secret ? (
            'اكتب الرسالة السرية لتُخفى داخل هذا النص.'
          ) : error ? (
            <span className="text-danger">{error}</span>
          ) : busy || !stats ? (
            locked ? 'يشفّر…' : 'يجهّز…'
          ) : (
            <>
              <span className="font-semibold text-accent">✓ رسالتك{locked ? ' المشفّرة' : ''} مخفية بداخلها</span> · الطول:{' '}
              {stats.units} حرفاً
            </>
          )}
        </div>
        {stats && stats.units > LONG_WARNING_UNITS && (
          <div className="mt-3 flex gap-2 rounded-xl bg-warn-soft p-3 text-[13px] leading-relaxed">
            <TriangleAlert size={17} className="mt-0.5 shrink-0 text-warn" aria-hidden />
            <span>رسالة طويلة: بعض التطبيقات تقصّ الرسائل الطويلة أو تطويها. جرّبها أولاً بإرسالها لنفسك.</span>
          </div>
        )}
      </Card>

      <div className="sticky bottom-0 -mx-4 bg-gradient-to-t from-bg via-bg to-transparent px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="flex gap-2">
          <Button icon={Copy} onClick={onCopy} disabled={!ready} className="flex-1">
            نسخ
          </Button>
          {canShare && (
            <Button icon={Share2} variant="secondary" onClick={onShare} disabled={!ready} className="flex-1">
              مشاركة
            </Button>
          )}
        </div>
        {(cover || secret || password) && (
          <Button icon={RotateCcw} variant="ghost" onClick={reset} className="mt-1 w-full min-h-10 text-sm">
            رسالة جديدة
          </Button>
        )}
      </div>
    </div>
  )
}
