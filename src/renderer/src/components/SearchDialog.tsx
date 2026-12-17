import { Search } from 'lucide-react'
import { Dialog } from 'radix-ui'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import type { ChatSummary } from '@shared/types'
import { nobu } from '../lib/api'
import { useLayout } from '../state/layout'
import { cx } from './ui'

export function SearchDialog() {
  const open = useLayout((s) => s.searchOpen)
  const setOpen = useLayout((s) => s.setSearchOpen)
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [results, setResults] = useState<ChatSummary[]>([])
  const [selected, setSelected] = useState(0)

  useEffect(() => {
    if (!open) return
    const t = setTimeout(() => {
      void nobu()
        .chats.search(q)
        .then((r) => {
          setResults(r.slice(0, 50))
          setSelected(0)
        })
    }, 150)
    return () => clearTimeout(t)
  }, [q, open])

  const go = (id: string) => {
    setOpen(false)
    setQ('')
    void navigate(`/chat/${id}`)
  }

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/30" />
        <Dialog.Content className="fixed left-1/2 top-[12vh] z-50 w-[min(36rem,92vw)] -translate-x-1/2 overflow-hidden rounded-2xl border border-line bg-popover shadow-popover">
          <Dialog.Title className="sr-only">Search chats</Dialog.Title>
          <div className="flex items-center gap-2 border-b border-line px-4">
            <Search size={16} className="text-ink-3" />
            <input
              autoFocus
              aria-label="Search chats"
              placeholder="Search chats…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') setSelected((i) => Math.min(i + 1, results.length - 1))
                if (e.key === 'ArrowUp') setSelected((i) => Math.max(i - 1, 0))
                if (e.key === 'Enter' && results[selected]) go(results[selected].id)
              }}
              className="h-12 flex-1 bg-transparent text-prose text-ink outline-none placeholder:text-ink-3"
            />
          </div>
          <ul className="max-h-[50vh] overflow-y-auto p-1">
            {results.length === 0 && <li className="px-3 py-6 text-center text-body text-ink-3">No chats found</li>}
            {results.map((r, i) => (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => go(r.id)}
                  onMouseEnter={() => setSelected(i)}
                  className={cx('flex h-9 w-full items-center rounded-lg px-3 text-left text-body text-ink', i === selected && 'bg-ghost-hover')}
                >
                  <span className="truncate">{r.title}</span>
                  <span className="ml-auto shrink-0 pl-3 text-caption text-ink-3">{new Date(r.updatedAt).toLocaleDateString()}</span>
                </button>
              </li>
            ))}
          </ul>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
