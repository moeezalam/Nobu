import { ArrowDown } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { activePath, siblings } from '@shared/tree'
import type { Chat } from '@shared/types'
import { useStream } from '../state/stream'
import { MessageItem, type MessageActions } from './MessageItem'

export function MessageList({ chat, actions, busy }: { chat: Chat; actions: MessageActions; busy: boolean }) {
  const live = useStream((s) => s.live)
  const path = activePath(chat.messages, chat.activeLeafId)
  const scroller = useRef<HTMLDivElement>(null)
  const [atBottom, setAtBottom] = useState(true)
  const last = path.at(-1)
  const liveLength = last ? (live[last.id]?.text.length ?? 0) + (live[last.id]?.reasoning.length ?? 0) : 0

  // Follow new content while the user is at the bottom; leave them alone if they scrolled up.
  useLayoutEffect(() => {
    const el = scroller.current
    if (el && atBottom) el.scrollTop = el.scrollHeight
  }, [path.length, liveLength, atBottom])

  useEffect(() => {
    setAtBottom(true)
  }, [chat.id])

  return (
    <div className="relative min-h-0 flex-1">
      <div
        ref={scroller}
        onScroll={(e) => {
          const el = e.currentTarget
          setAtBottom(el.scrollHeight - el.scrollTop - el.clientHeight < 48)
        }}
        className="h-full overflow-y-auto"
      >
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-6 pb-8 pt-4">
          {path.map((m) => {
            const sibs = siblings(chat.messages, m.id)
            return (
              <MessageItem
                key={m.id}
                message={m}
                live={live[m.id]}
                siblingIndex={sibs.findIndex((s) => s.id === m.id)}
                siblingCount={sibs.length}
                actions={actions}
                busy={busy}
              />
            )
          })}
        </div>
      </div>
      {!atBottom && (
        <button
          type="button"
          onClick={() => {
            const el = scroller.current
            if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
          }}
          className="absolute bottom-3 left-1/2 inline-flex -translate-x-1/2 items-center gap-1 rounded-full border border-line bg-popover px-3 py-1.5 text-footnote text-ink shadow-popover"
        >
          <ArrowDown size={14} /> Jump to latest
        </button>
      )}
    </div>
  )
}
