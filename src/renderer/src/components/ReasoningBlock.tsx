import { ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { cx } from './ui'

export function ReasoningBlock({ text, active }: { text: string; active: boolean }) {
  const [open, setOpen] = useState(false)
  if (!text) return null
  return (
    <div className="mb-2">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center gap-1 rounded-md px-1 py-0.5 font-sans text-footnote text-ink-2 hover:text-ink"
      >
        <ChevronRight size={14} className={cx('transition-transform', open && 'rotate-90')} />
        <span className={cx(active && 'animate-pulse')}>{active ? 'Thinking…' : 'Thought process'}</span>
      </button>
      {open && (
        <div className="mt-1 whitespace-pre-wrap border-l-2 border-line pl-3 font-sans text-footnote leading-relaxed text-ink-2">{text}</div>
      )}
    </div>
  )
}
