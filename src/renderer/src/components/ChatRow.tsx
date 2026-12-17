import { Ellipsis, Pencil, Pin, PinOff, Trash2 } from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import type { ChatSummary } from '@shared/types'
import { cx, MenuContent, MenuItem } from './ui'

export function ChatRow({
  chat,
  active,
  onRename,
  onTogglePin,
  onDelete
}: {
  chat: ChatSummary
  active: boolean
  onRename: (title: string) => void
  onTogglePin: () => void
  onDelete: () => void
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(chat.title)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (editing) inputRef.current?.select()
  }, [editing])

  const commit = () => {
    setEditing(false)
    if (draft.trim() && draft.trim() !== chat.title) onRename(draft.trim())
  }

  if (editing) {
    return (
      <li>
        <input
          ref={inputRef}
          aria-label="Chat title"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commit()
            if (e.key === 'Escape') {
              setDraft(chat.title)
              setEditing(false)
            }
          }}
          className="h-8 w-full rounded-nobu border border-line bg-surface-1 px-2 text-body text-ink outline-none focus:border-accent"
        />
      </li>
    )
  }

  return (
    <li className="group relative">
      <Link
        to={`/chat/${chat.id}`}
        className={cx(
          'flex h-8 items-center rounded-nobu pl-2 pr-8 text-body text-ink',
          active ? 'bg-ghost-selected' : 'hover:bg-ghost-hover'
        )}
      >
        <span className="truncate">{chat.title}</span>
      </Link>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <button
            type="button"
            aria-label={`More options for ${chat.title}`}
            className="absolute right-1 top-1 inline-flex size-6 items-center justify-center rounded-md text-ink-2 opacity-0 hover:bg-ghost-hover hover:text-ink focus-visible:opacity-100 group-hover:opacity-100 data-[state=open]:opacity-100"
          >
            <Ellipsis size={16} />
          </button>
        </DropdownMenu.Trigger>
        <MenuContent align="start">
          <MenuItem
            onSelect={() => {
              setDraft(chat.title)
              setEditing(true)
            }}
          >
            <Pencil size={15} /> Rename
          </MenuItem>
          <MenuItem onSelect={onTogglePin}>
            {chat.pinned ? <PinOff size={15} /> : <Pin size={15} />} {chat.pinned ? 'Unpin' : 'Pin'}
          </MenuItem>
          <MenuItem danger onSelect={onDelete}>
            <Trash2 size={15} /> Delete
          </MenuItem>
        </MenuContent>
      </DropdownMenu.Root>
    </li>
  )
}
