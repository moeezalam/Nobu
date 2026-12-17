import { ArrowUp, Lightbulb, Paperclip, Plus, Square } from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import { useEffect, useMemo, useRef, useState } from 'react'
import { effectiveCapabilities } from '@shared/capabilities'
import type { ModelCapabilities, ModelRef, Part } from '@shared/types'
import { nobu } from '../lib/api'
import { usableProviders, useProviders } from '../state/providers'
import { useSettings } from '../state/settings'
import { AttachmentChip } from './AttachmentChip'
import type { ComposerSlotProps } from './ChatView'
import { ModelPicker } from './ModelPicker'
import { cx, IconButton, menuContentClass, menuItemClass } from './ui'

const NO_CAPS: ModelCapabilities = { vision: false, tools: false, reasoning: false }
export const NO_VISION_WARNING = "This model can't read images; it will get a note instead"
const isMac = () => window.nobu?.app.platform === 'darwin'
const SHORTCUT_ATTACH = typeof window !== 'undefined' && isMac() ? '⌘U' : 'Ctrl+U'

export function Composer({ chat, parentId, busy, onSent }: ComposerSlotProps) {
  const providers = useProviders((s) => s.views)
  const loadProviders = useProviders((s) => s.load)
  const settings = useSettings((s) => s.settings)
  const updateSettings = useSettings((s) => s.update)

  const [text, setText] = useState('')
  const [attachments, setAttachments] = useState<Part[]>([])
  const [errors, setErrors] = useState<string[]>([])
  const [sending, setSending] = useState(false)
  const [draftChatId, setDraftChatId] = useState<string | null>(null)
  const [localModel, setLocalModel] = useState<ModelRef | null>(null)
  const [localReasoning, setLocalReasoning] = useState(false)
  const composing = useRef(false)
  const box = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    void loadProviders().catch(() => {})
  }, [loadProviders])

  useEffect(() => {
    box.current?.focus()
    setLocalModel(null)
  }, [chat?.id])

  const usable = usableProviders(providers)
  const firstModel: ModelRef | null = usable[0]?.models[0] ? { providerId: usable[0].id, modelId: usable[0].models[0].id } : null
  // A model picked in this composer wins until the user switches chats; then the chat's own model applies.
  const model: ModelRef | null = localModel ?? chat?.modelRef ?? settings?.defaultModel ?? firstModel
  const reasoning = chat ? chat.reasoning : localReasoning

  const caps = useMemo(() => {
    const m = providers.find((p) => p.id === model?.providerId)?.models.find((x) => x.id === model?.modelId)
    return m ? effectiveCapabilities(m) : NO_CAPS
  }, [providers, model])

  const autoGrow = () => {
    const el = box.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, window.innerHeight * 0.4)}px`
  }

  const ensureChat = async (): Promise<string> => {
    if (chat) return chat.id
    if (draftChatId) return draftChatId
    const created = await nobu().chats.create()
    setDraftChatId(created.id)
    return created.id
  }

  const pickModel = (ref: ModelRef) => {
    setLocalModel(ref)
    void updateSettings({ defaultModel: ref })
    if (chat) void nobu().chats.update(chat.id, { modelRef: ref })
  }

  const toggleReasoning = () => {
    if (chat) void nobu().chats.update(chat.id, { reasoning: !chat.reasoning }).then(() => onSent(chat.id))
    else setLocalReasoning((r) => !r)
  }

  const attach = async () => {
    try {
      const chatId = await ensureChat()
      const { parts, errors: errs } = await nobu().files.pickAttachments(chatId)
      setAttachments((a) => [...a, ...parts])
      setErrors(errs)
    } catch (err) {
      setErrors([err instanceof Error ? err.message : String(err)])
    }
  }

  const attachRef = useRef(attach)
  attachRef.current = attach
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = isMac() ? e.metaKey : e.ctrlKey
      if (mod && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'u') {
        e.preventDefault()
        void attachRef.current()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const send = async () => {
    const trimmed = text.trim()
    if ((!trimmed && attachments.length === 0) || sending || busy) return
    if (!model) {
      setErrors(['Pick a model first.'])
      return
    }
    setSending(true)
    setErrors([])
    try {
      const chatId = await ensureChat()
      if (!chat) await nobu().chats.update(chatId, { modelRef: model, reasoning })
      const parts: Part[] = [...attachments, ...(trimmed ? [{ type: 'text' as const, text: trimmed }] : [])]
      await nobu().chat.send({ chatId, parentId, parts, modelRef: model })
      setText('')
      setAttachments([])
      setDraftChatId(null)
      requestAnimationFrame(autoGrow)
      onSent(chatId)
    } catch (err) {
      setErrors([err instanceof Error ? err.message : String(err)])
    } finally {
      setSending(false)
    }
  }

  const canSend = (text.trim().length > 0 || attachments.length > 0) && !sending

  return (
    <div>
      <div
        className="rounded-composer border border-transparent bg-surface-2 shadow-[0_0_0_1px_var(--nobu-composer-ring),0_2px_8px_0_rgb(0_0_0/0.04)] focus-within:shadow-[0_0_0_1px_var(--nobu-composer-ring),0_4px_16px_0_rgb(0_0_0/0.08)]"
      >
        {attachments.length > 0 && (
          <div className="flex flex-wrap gap-2 px-3 pt-3">
            {attachments.map((p, i) => (
              <AttachmentChip
                key={i}
                part={p}
                warning={p.type === 'image' && !caps.vision ? NO_VISION_WARNING : undefined}
                onRemove={() => setAttachments((a) => a.filter((_, j) => j !== i))}
              />
            ))}
          </div>
        )}
        <textarea
          ref={box}
          aria-label="Message"
          rows={1}
          value={text}
          placeholder={chat && chat.messages.length > 0 ? 'Reply to Nobu…' : 'How can I help you today?'}
          onChange={(e) => {
            setText(e.target.value)
            autoGrow()
          }}
          onCompositionStart={() => (composing.current = true)}
          onCompositionEnd={() => (composing.current = false)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || e.shiftKey) return
            if (composing.current || e.nativeEvent.isComposing) return
            e.preventDefault()
            void send()
          }}
          className="block max-h-[40vh] min-h-[3.25rem] w-full resize-none bg-transparent px-4 pt-3.5 text-prose leading-6 text-ink outline-none placeholder:text-ink-3"
        />
        <div className="flex items-center gap-1 px-2 pb-2">
          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <IconButton label="Add files and more" tooltip={false} className="data-[state=open]:bg-ghost-hover">
                <Plus size={18} />
              </IconButton>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content side="top" align="start" sideOffset={6} className={`${menuContentClass} w-64`}>
                <DropdownMenu.Item onSelect={() => void attach()} className={menuItemClass}>
                  <Paperclip size={15} className="text-ink-2" /> Add files or photos
                  <span className="ml-auto text-caption text-ink-3">{SHORTCUT_ATTACH}</span>
                </DropdownMenu.Item>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
          {caps.reasoning && (
            <IconButton
              label={reasoning ? 'Extended thinking: on' : 'Extended thinking: off'}
              aria-pressed={reasoning}
              onClick={toggleReasoning}
              className={cx(reasoning && 'bg-bg-accent text-ink-accent hover:bg-bg-accent hover:text-ink-accent')}
            >
              <Lightbulb size={17} />
            </IconButton>
          )}
          <div className="ml-auto flex items-center gap-1">
            <ModelPicker value={model} providers={providers} onChange={pickModel} />
            {busy ? (
              <button
                type="button"
                aria-label="Stop"
                onClick={() => chat && void nobu().chat.stop(chat.id)}
                className="inline-flex size-8 items-center justify-center rounded-nobu bg-primary text-on-primary hover:bg-primary-hover"
              >
                <Square size={13} fill="currentColor" />
              </button>
            ) : (
              <button
                type="button"
                aria-label="Send"
                disabled={!canSend}
                onClick={() => void send()}
                className="inline-flex size-8 items-center justify-center rounded-nobu bg-clay-strong text-white transition-colors hover:bg-clay disabled:bg-disabled disabled:text-ink-3"
              >
                <ArrowUp size={17} />
              </button>
            )}
          </div>
        </div>
      </div>
      {errors.length > 0 && (
        <ul role="alert" className="mt-2 space-y-0.5 px-2 text-footnote text-ink-danger">
          {errors.map((e, i) => (
            <li key={i}>{e}</li>
          ))}
        </ul>
      )}
      {usable.length === 0 && providers.length > 0 && (
        <p className="mt-2 px-2 text-footnote text-ink-3">No models are set up yet. Open Settings → Models to add one.</p>
      )}
    </div>
  )
}
