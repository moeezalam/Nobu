import { AlertCircle, Check, ChevronLeft, ChevronRight, Copy, FileText, Pencil, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import type { Message, MessageStatus } from '@shared/types'
import { nobu } from '../lib/api'
import type { LiveMessage } from '../state/stream'
import { Markdown } from './Markdown'
import { NobuMark } from './NobuMark'
import { ReasoningBlock } from './ReasoningBlock'
import { Button, IconButton } from './ui'

export interface MessageActions {
  onEdit(message: Message, text: string): void
  onRetry(message: Message): void
  onSwitchSibling(message: Message, dir: -1 | 1): void
}

function textOf(m: Message): string {
  return m.parts
    .filter((p) => p.type === 'text')
    .map((p) => p.text)
    .join('')
}

function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false)
  return (
    <IconButton
      size="sm"
      label={done ? 'Copied' : 'Copy'}
      onClick={() =>
        void navigator.clipboard?.writeText(text).then(() => {
          setDone(true)
          setTimeout(() => setDone(false), 1500)
        })
      }
    >
      {done ? <Check size={14} /> : <Copy size={14} />}
    </IconButton>
  )
}

function SiblingSwitcher({ index, count, onMove }: { index: number; count: number; onMove: (dir: -1 | 1) => void }) {
  if (count < 2) return null
  return (
    <span className="inline-flex items-center font-sans text-caption text-ink-2" aria-label={`Version ${index + 1} of ${count}`}>
      <IconButton size="sm" label="Previous version" disabled={index === 0} onClick={() => onMove(-1)}>
        <ChevronLeft size={14} />
      </IconButton>
      <span className="tabular-nums">
        {index + 1}/{count}
      </span>
      <IconButton size="sm" label="Next version" disabled={index === count - 1} onClick={() => onMove(1)}>
        <ChevronRight size={14} />
      </IconButton>
    </span>
  )
}

export function MessageItem({
  message,
  live,
  siblingIndex,
  siblingCount,
  actions,
  busy
}: {
  message: Message
  live?: LiveMessage
  siblingIndex: number
  siblingCount: number
  actions: MessageActions
  busy: boolean
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')

  if (message.role === 'user') {
    const text = textOf(message)
    const attachments = message.parts.filter((p) => p.type !== 'text')
    if (editing) {
      return (
        <div className="flex flex-col items-end gap-2">
          <textarea
            aria-label="Edit message"
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={Math.min(10, Math.max(2, draft.split('\n').length))}
            className="w-full max-w-[75%] resize-none rounded-2xl border border-line bg-surface-1 px-4 py-2.5 text-prose text-ink outline-none focus:border-accent"
          />
          <div className="flex gap-2">
            <Button onClick={() => setEditing(false)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={!draft.trim() || busy}
              onClick={() => {
                setEditing(false)
                actions.onEdit(message, draft.trim())
              }}
            >
              Send
            </Button>
          </div>
        </div>
      )
    }
    return (
      <div className="group flex flex-col items-end">
        {attachments.length > 0 && (
          <div className="mb-1.5 flex max-w-[75%] flex-wrap justify-end gap-1.5">
            {attachments.map((p, i) =>
              p.type === 'image' ? (
                <img key={i} src={nobu().files.fileUrl(p.path)} alt="" className="max-h-40 rounded-xl border border-line object-cover" />
              ) : p.type === 'file' ? (
                <span key={i} className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-card px-2.5 py-1.5 text-footnote text-ink-2">
                  <FileText size={14} /> {p.name}
                </span>
              ) : null
            )}
          </div>
        )}
        {text && <div className="max-w-[75%] whitespace-pre-wrap break-words rounded-2xl bg-card px-4 py-2.5 text-prose text-ink">{text}</div>}
        <div className="mt-1 flex h-7 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
          <SiblingSwitcher index={siblingIndex} count={siblingCount} onMove={(d) => actions.onSwitchSibling(message, d)} />
          <IconButton
            size="sm"
            label="Edit"
            disabled={busy}
            onClick={() => {
              setDraft(text)
              setEditing(true)
            }}
          >
            <Pencil size={14} />
          </IconButton>
          <CopyButton text={text} />
        </div>
      </div>
    )
  }

  // Assistant: stored copy, overlaid with live stream data while it is still streaming on disk.
  const streamingOnDisk = message.status === 'streaming'
  const storedText = textOf(message)
  const storedReasoning = message.parts.find((p) => p.type === 'reasoning')?.text ?? ''
  const text = streamingOnDisk && live ? live.text : storedText
  const reasoning = streamingOnDisk && live ? live.reasoning : storedReasoning
  const status: MessageStatus = (streamingOnDisk && live ? live.status : message.status) ?? 'done'
  const error = (streamingOnDisk && live ? live.error : undefined) ?? message.error
  const active = status === 'streaming'

  return (
    <div className="group">
      <ReasoningBlock text={reasoning} active={active && !text} />
      {text ? (
        <div className="font-voice text-prose leading-7 text-ink">
          <Markdown text={text} />
        </div>
      ) : (
        active && <NobuMark size={22} className="animate-pulse" />
      )}
      {status === 'stopped' && <p className="mt-1 font-sans text-footnote text-ink-3">Stopped</p>}
      {status === 'error' && (
        <div role="alert" className="mt-2 flex items-start gap-2 rounded-nobu border border-line-danger bg-bg-danger px-3 py-2 font-sans text-body text-ink-danger">
          <AlertCircle size={16} className="mt-0.5 shrink-0" />
          <span className="flex-1 break-words">{error ?? 'Something went wrong.'}</span>
          <Button variant="ghost" className="h-6 px-2" disabled={busy} onClick={() => actions.onRetry(message)}>
            Retry
          </Button>
        </div>
      )}
      {!active && (
        <div className="mt-1 flex h-7 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
          {text && <CopyButton text={text} />}
          <IconButton size="sm" label="Retry" disabled={busy} onClick={() => actions.onRetry(message)}>
            <RotateCcw size={14} />
          </IconButton>
          <SiblingSwitcher index={siblingIndex} count={siblingCount} onMove={(d) => actions.onSwitchSibling(message, d)} />
          {message.modelRef && <span className="ml-2 font-sans text-caption text-ink-3">{message.modelRef.modelId}</span>}
        </div>
      )}
    </div>
  )
}
