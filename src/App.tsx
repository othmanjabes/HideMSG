import { useCallback, useEffect, useRef, useState } from 'react'
import { Download, Eye, EyeOff, ShieldCheck } from 'lucide-react'
import { HidePanel } from './components/HidePanel'
import { RevealPanel } from './components/RevealPanel'
import { useInstallPrompt } from './lib/install'

type Tab = 'hide' | 'reveal'

const tabFromHash = (): Tab => (location.hash === '#reveal' ? 'reveal' : 'hide')

export function Logo({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <rect width="64" height="64" rx="16" fill="var(--accent)" />
      <path
        d="M15 22c0-4.4 3.6-8 8-8h18c4.4 0 8 3.6 8 8v14c0 4.4-3.6 8-8 8H27l-8 6v-6.5c-2.4-1.4-4-4-4-6.9V22z"
        fill="var(--accent-ink)"
      />
      <circle cx="40" cy="35" r="4.2" fill="var(--accent)" />
    </svg>
  )
}

export default function App() {
  const [tab, setTab] = useState<Tab>(tabFromHash)
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null)
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const install = useInstallPrompt()

  useEffect(() => {
    const onHash = () => setTab(tabFromHash())
    addEventListener('hashchange', onHash)
    return () => removeEventListener('hashchange', onHash)
  }, [])

  const select = (t: Tab) => {
    setTab(t)
    history.replaceState(null, '', t === 'reveal' ? '#reveal' : location.pathname + location.search)
  }

  const showToast = useCallback((text: string) => {
    clearTimeout(toastTimer.current)
    setToast({ id: Date.now(), text })
    toastTimer.current = setTimeout(() => setToast(null), 2600)
  }, [])

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col px-4 pt-[max(1.25rem,env(safe-area-inset-top))]">
      <header className="mb-5 flex items-center gap-3">
        <Logo />
        <div>
          <h1 className="text-xl font-bold leading-tight">رسالة مخفية</h1>
          <p className="text-[13px] text-muted">لا تظهر، ولا يظهر أنها مخفية.</p>
        </div>
      </header>

      <div role="tablist" aria-label="الوضع" className="mb-4 grid grid-cols-2 gap-1 rounded-2xl bg-surface-2 p-1">
        {(
          [
            ['hide', 'إخفاء', EyeOff],
            ['reveal', 'كشف', Eye],
          ] as const
        ).map(([key, label, Icon]) => (
          <button
            key={key}
            role="tab"
            id={`tab-${key}`}
            aria-selected={tab === key}
            aria-controls={`panel-${key}`}
            onClick={() => select(key)}
            className={`flex min-h-11 items-center justify-center gap-2 rounded-xl text-[15px] font-semibold transition ${
              tab === key ? 'bg-accent-soft text-accent shadow-sm ring-1 ring-accent/25' : 'text-muted hover:text-ink'
            }`}
          >
            <Icon size={18} aria-hidden />
            {label}
          </button>
        ))}
      </div>

      <main className="flex-1">
        {/* اللوحتان تبقيان محمّلتين حتى لا يضيع ما كُتب عند التنقل بينهما */}
        <div role="tabpanel" id="panel-hide" aria-labelledby="tab-hide" hidden={tab !== 'hide'}>
          <HidePanel onToast={showToast} />
        </div>
        <div role="tabpanel" id="panel-reveal" aria-labelledby="tab-reveal" hidden={tab !== 'reveal'}>
          <RevealPanel onToast={showToast} />
        </div>
      </main>

      <footer className="mt-6 space-y-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-[13px] leading-relaxed text-muted">
        <p className="flex items-center gap-2">
          <ShieldCheck size={16} className="shrink-0 text-accent" aria-hidden />
          كل شيء يحدث على جهازك: بلا خوادم، بلا حسابات، ولا يُحفظ شيء.
        </p>

        {install.kind === 'prompt' && (
          <button onClick={install.prompt} className="inline-flex items-center gap-2 font-semibold text-accent">
            <Download size={16} aria-hidden />
            ثبّت التطبيق على جهازك
          </button>
        )}
        {install.kind === 'ios' && <p>لتثبيته على الآيفون: زر المشاركة ← «إضافة إلى الشاشة الرئيسية».</p>}

        <details className="rounded-xl bg-surface-2 p-3 [&_summary]:cursor-pointer">
          <summary className="font-semibold text-ink">كيف يعمل؟ وما حدوده؟</summary>
          <ul className="mt-2 list-disc space-y-1.5 ps-5">
            <li>
              تتحول رسالتك إلى رموز يونيكود غير مرئية تلتصق بحرف واحد من النص الظاهر، فلا تُرى ولا تغيّر شكله ولا عدد
              حروفه، والمؤشر يقفز فوقها كأنها غير موجودة.
            </li>
            <li>يحتاج صديقك هذه الصفحة ليكشفها: ينسخ الرسالة ثم «الصق واكشف».</li>
            <li>
              الإخفاء يخدع العين، لا البرامج المتخصصة في كشف الرموز غير المرئية. لحماية المحتوى نفسه استخدم القفل بكلمة
              سر (تشفير AES-256).
            </li>
            <li>بعض التطبيقات قد تحذف الرموز غير المرئية. إن حدث ذلك ستخبرك الصفحة أن الرسالة تضررت، لا رموزاً غريبة.</li>
          </ul>
        </details>
      </footer>

      {toast && (
        <div
          key={toast.id}
          role="status"
          className="pointer-events-none fixed inset-x-0 bottom-28 z-50 flex justify-center px-4"
          style={{ animation: 'toast-in .2s ease-out' }}
        >
          <p className="rounded-full bg-ink px-4 py-2.5 text-sm font-semibold text-bg shadow-lg">{toast.text}</p>
        </div>
      )}
    </div>
  )
}
