import { Switch } from 'radix-ui'
import type { ReactNode } from 'react'
import { cx } from '../components/ui'

export function PageTitle({ children }: { children: ReactNode }) {
  return <h1 className="mb-6 text-page-title font-semibold text-ink">{children}</h1>
}

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5 py-3">
      <span className="text-body font-medium text-ink">{label}</span>
      {children}
      {hint && <span className="text-footnote text-ink-3">{hint}</span>}
    </div>
  )
}

export const inputClass =
  'h-9 w-full rounded-nobu border border-line bg-surface-1 px-3 text-body text-ink outline-none placeholder:text-ink-3 focus:border-accent'

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <Switch.Root
      checked={checked}
      onCheckedChange={onChange}
      aria-label={label}
      className="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full bg-ghost-selected transition-colors data-[state=checked]:bg-accent"
    >
      <Switch.Thumb className="block size-4 translate-x-0.5 rounded-full bg-white shadow transition-transform data-[state=checked]:translate-x-[18px]" />
    </Switch.Root>
  )
}

export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  label
}: {
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
  label: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex w-fit gap-0.5 rounded-nobu bg-secondary p-0.5">
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          className={cx(
            'h-7 rounded-md px-3 text-footnote font-medium transition-colors',
            o.value === value ? 'bg-surface-1 text-ink shadow-sm' : 'text-ink-2 hover:text-ink'
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
