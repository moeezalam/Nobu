import { PanelLeft, Search, SquarePen } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import type { ChatSummary } from '@shared/types'
import { useChats } from '../state/chats'
import { useLayout } from '../state/layout'
import { ChatRow } from './ChatRow'
import { NobuMark } from './NobuMark'
import { ProfileMenu } from './ProfileMenu'
import { ConfirmDialog, IconButton } from './ui'

function Section({ label, chats, activeId, onDelete }: { label: string; chats: ChatSummary[]; activeId: string | null; onDelete: (c: ChatSummary) => void }) {
  const rename = useChats((s) => s.rename)
  const togglePin = useChats((s) => s.togglePin)
  if (chats.length === 0) return null
  return (
    <section className="mt-4">
      <h2 className="px-2 pb-1 text-caption font-medium text-ink-3">{label}</h2>
      <ul aria-label={label} className="flex flex-col gap-px">
        {chats.map((c) => (
          <ChatRow
            key={c.id}
            chat={c}
            active={c.id === activeId}
            onRename={(t) => void rename(c.id, t)}
            onTogglePin={() => void togglePin(c.id)}
            onDelete={() => onDelete(c)}
          />
        ))}
      </ul>
    </section>
  )
}

export function Sidebar() {
  const summaries = useChats((s) => s.summaries)
  const refresh = useChats((s) => s.refresh)
  const remove = useChats((s) => s.remove)
  const toggleSidebar = useLayout((s) => s.toggleSidebar)
  const setSearchOpen = useLayout((s) => s.setSearchOpen)
  const navigate = useNavigate()
  const location = useLocation()
  const activeId = location.pathname.startsWith('/chat/') ? location.pathname.slice('/chat/'.length) : null
  const [pendingDelete, setPendingDelete] = useState<ChatSummary | null>(null)
  const isMac = window.nobu?.app.platform === 'darwin'

  useEffect(() => {
    void refresh()
  }, [refresh])

  const pinned = summaries.filter((c) => c.pinned)
  const recents = summaries.filter((c) => !c.pinned)

  return (
    <nav aria-label="Sidebar" className="flex h-full w-72 shrink-0 flex-col border-r border-line bg-sidebar">
      <div className={`drag flex h-10 shrink-0 items-center gap-1 ${isMac ? 'pl-20' : 'pl-2'} pr-2`}>
        <IconButton label="Close sidebar (Ctrl+B)" onClick={toggleSidebar}>
          <PanelLeft size={18} />
        </IconButton>
        <span className="ml-1 flex items-center gap-1.5 text-heading font-semibold text-ink">
          <NobuMark size={16} /> Nobu
        </span>
      </div>

      <div className="flex flex-col gap-px px-2 pt-1">
        <button
          type="button"
          onClick={() => void navigate('/')}
          className="flex h-8 items-center gap-2 rounded-nobu px-2 text-body font-medium text-ink hover:bg-ghost-hover"
        >
          <SquarePen size={16} className="text-ink-2" /> New chat
        </button>
        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          className="flex h-8 items-center gap-2 rounded-nobu px-2 text-body text-ink hover:bg-ghost-hover"
        >
          <Search size={16} className="text-ink-2" /> Search
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
        <Section label="Pinned" chats={pinned} activeId={activeId} onDelete={setPendingDelete} />
        <Section label="Recents" chats={recents} activeId={activeId} onDelete={setPendingDelete} />
        {summaries.length === 0 && <p className="px-2 pt-6 text-footnote text-ink-3">Your chats will show up here.</p>}
      </div>

      <div className="border-t border-line p-2">
        <ProfileMenu />
      </div>

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => !open && setPendingDelete(null)}
        title="Delete chat?"
        description={`"${pendingDelete?.title ?? ''}" will be deleted. This can't be undone.`}
        confirmLabel="Delete"
        onConfirm={() => {
          const target = pendingDelete
          setPendingDelete(null)
          if (!target) return
          void remove(target.id).then(() => {
            if (target.id === activeId) void navigate('/')
          })
        }}
      />
    </nav>
  )
}
