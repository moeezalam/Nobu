import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { activePath, latestLeaf, siblings } from '@shared/tree'
import type { Chat, Message, Part } from '@shared/types'
import { nobu } from '../lib/api'
import { useStream } from '../state/stream'
import { ChatHeader } from './ChatHeader'
import { MainHeader } from './MainHeader'
import type { MessageActions } from './MessageItem'
import { MessageList } from './MessageList'

export function ChatView({ chatId, composer }: { chatId: string; composer: (props: ComposerSlotProps) => React.ReactNode }) {
  const [chat, setChat] = useState<Chat | null | undefined>(undefined)
  const [actionError, setActionError] = useState<string | null>(null)
  const version = useStream((s) => s.version[chatId] ?? 0)
  const live = useStream((s) => s.live)

  const reload = useCallback(async () => {
    setChat(await nobu().chats.get(chatId))
  }, [chatId])

  useEffect(() => {
    void reload()
  }, [reload, version])

  if (chat === undefined) return <MainHeader />
  if (chat === null) {
    return (
      <>
        <MainHeader />
        <div className="flex flex-1 flex-col items-center justify-center gap-2 text-ink-2">
          <p>This chat no longer exists.</p>
          <Link to="/" className="text-ink underline">
            Start a new chat
          </Link>
        </div>
      </>
    )
  }

  const last = activePath(chat.messages, chat.activeLeafId).at(-1)
  const busy = last?.status === 'streaming' && (live[last.id]?.status ?? 'streaming') === 'streaming'

  const run = (fn: () => Promise<unknown>) => {
    setActionError(null)
    fn()
      .then(reload)
      .catch((err: unknown) => setActionError(err instanceof Error ? err.message : String(err)))
  }

  const actions: MessageActions = {
    onEdit(message: Message, text: string) {
      if (!chat.modelRef) return setActionError('Pick a model first.')
      const parts: Part[] = [...message.parts.filter((p) => p.type !== 'text'), { type: 'text', text }]
      run(() => nobu().chat.send({ chatId, parentId: message.parentId, parts, modelRef: chat.modelRef! }))
    },
    onRetry(message: Message) {
      if (message.parentId) run(() => nobu().chat.regenerate(chatId, message.parentId!))
    },
    onSwitchSibling(message: Message, dir: -1 | 1) {
      const sibs = siblings(chat.messages, message.id)
      const target = sibs[sibs.findIndex((s) => s.id === message.id) + dir]
      if (target) run(() => nobu().chats.update(chatId, { activeLeafId: latestLeaf(chat.messages, target.id) }))
    }
  }

  return (
    <>
      <MainHeader>
        <ChatHeader key={chat.id + chat.title} chat={chat} onChanged={() => void reload()} />
      </MainHeader>
      <MessageList chat={chat} actions={actions} busy={busy} />
      {actionError && (
        <p role="alert" className="mx-auto mb-1 w-full max-w-3xl px-6 text-footnote text-ink-danger">
          {actionError}
        </p>
      )}
      <div className="mx-auto w-full max-w-3xl px-4 pb-4">
        {composer({ chat, parentId: chat.activeLeafId, busy, onSent: () => void reload() })}
      </div>
    </>
  )
}

export interface ComposerSlotProps {
  chat: Chat | null
  parentId: string | null
  busy: boolean
  onSent: (chatId: string) => void
}
