import { forwardRef, useId, useState, type ButtonHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react'
import { Eye, EyeOff, type LucideIcon } from 'lucide-react'

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-line bg-surface p-4 ${className}`}>{children}</section>
}

export function FieldLabel({ htmlFor, children, aside }: { htmlFor: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-2 flex items-baseline justify-between gap-3">
      <label htmlFor={htmlFor} className="text-sm font-semibold">
        {children}
      </label>
      {aside}
    </div>
  )
}

export function Hint({ children, tone = 'muted' }: { children: ReactNode; tone?: 'muted' | 'warn' | 'danger' }) {
  const color = tone === 'warn' ? 'text-warn' : tone === 'danger' ? 'text-danger' : 'text-muted'
  return <p className={`mt-2 text-[13px] leading-relaxed ${color}`}>{children}</p>
}

export const TextArea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function TextArea(
  { className = '', ...rest },
  ref,
) {
  return (
    <textarea
      ref={ref}
      // حقل فارغ مع dir=auto يُحاذى لليسار؛ نثبّته يميناً حتى يُكتب فيه شيء.
      dir={rest.value ? 'auto' : 'rtl'}
      {...rest}
      className={`block w-full resize-none rounded-xl border border-line bg-surface-2 px-3.5 py-3 leading-relaxed text-ink outline-none transition [field-sizing:content] placeholder:text-muted/70 focus:border-accent focus:ring-4 focus:ring-accent/15 ${className}`}
    />
  )
})

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost'
  icon?: LucideIcon
}

export function Button({ variant = 'primary', icon: Icon, children, className = '', ...rest }: ButtonProps) {
  const styles = {
    primary: 'bg-accent text-accent-ink hover:bg-accent-hover shadow-sm',
    secondary: 'bg-surface text-ink border border-line hover:bg-surface-2',
    ghost: 'text-muted hover:text-ink hover:bg-surface-2',
  }[variant]
  return (
    <button
      type="button"
      {...rest}
      className={`inline-flex min-h-12 items-center whitespace-nowrap justify-center gap-2 rounded-xl px-4 font-semibold transition active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 ${styles} ${className}`}
    >
      {Icon && <Icon size={19} strokeWidth={2.2} aria-hidden />}
      {children}
    </button>
  )
}

export function Switch({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  const id = useId()
  return (
    <label htmlFor={id} className="flex cursor-pointer select-none items-center justify-between gap-3">
      <span className="text-sm font-semibold">{children}</span>
      <span className="relative inline-flex">
        <input
          id={id}
          type="checkbox"
          role="switch"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="peer sr-only"
        />
        <span className="h-7 w-12 rounded-full bg-line transition peer-checked:bg-accent peer-focus-visible:ring-4 peer-focus-visible:ring-accent/30" />
        <span className="absolute top-1 right-1 size-5 rounded-full bg-white shadow transition peer-checked:-translate-x-5" />
      </span>
    </label>
  )
}

export function PasswordInput({
  value,
  onChange,
  id,
  placeholder,
  autoFocus,
  invalid,
  autoComplete = 'off',
}: {
  value: string
  onChange: (v: string) => void
  id: string
  placeholder?: string
  autoFocus?: boolean
  invalid?: boolean
  autoComplete?: string
}) {
  const [shown, setShown] = useState(false)
  return (
    <div className="relative">
      <input
        id={id}
        type={shown ? 'text' : 'password'}
        dir={value ? 'auto' : 'rtl'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoFocus={autoFocus}
        autoComplete={autoComplete}
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        aria-invalid={invalid || undefined}
        className={`block min-h-12 w-full rounded-xl border bg-surface-2 py-3 ps-3.5 pe-12 text-ink outline-none transition placeholder:text-muted/70 focus:ring-4 ${
          invalid ? 'border-danger focus:ring-danger/15' : 'border-line focus:border-accent focus:ring-accent/15'
        }`}
      />
      <button
        type="button"
        onClick={() => setShown((s) => !s)}
        aria-label={shown ? 'إخفاء كلمة السر' : 'إظهار كلمة السر'}
        className="absolute inset-y-0 end-0 flex w-12 items-center justify-center rounded-e-xl text-muted hover:text-ink"
      >
        {shown ? <EyeOff size={19} aria-hidden /> : <Eye size={19} aria-hidden />}
      </button>
    </div>
  )
}

export function Notice({
  icon: Icon,
  tone,
  title,
  children,
}: {
  icon: LucideIcon
  tone: 'info' | 'warn' | 'danger' | 'success'
  title: ReactNode
  children?: ReactNode
}) {
  const styles = {
    info: 'bg-surface-2 text-ink',
    warn: 'bg-warn-soft text-ink',
    danger: 'bg-danger-soft text-ink',
    success: 'bg-accent-soft text-ink',
  }[tone]
  const iconColor = { info: 'text-muted', warn: 'text-warn', danger: 'text-danger', success: 'text-accent' }[tone]
  return (
    <div className={`flex gap-3 rounded-xl p-3.5 ${styles}`}>
      <Icon size={20} className={`mt-0.5 shrink-0 ${iconColor}`} aria-hidden />
      <div className="min-w-0 text-sm leading-relaxed">
        <p className="font-semibold">{title}</p>
        {children && <div className="mt-1 text-muted">{children}</div>}
      </div>
    </div>
  )
}
