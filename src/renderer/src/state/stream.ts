import { create } from 'zustand'
import type { MessageStatus, StreamEvent } from '@shared/types'
import { nobu } from '../lib/api'

export interface LiveMessage {
  text: string
  reasoning: string
  status: MessageStatus
  error?: string
}

interface StreamState {
  /** In-flight (and just-finished) replies by message id. */
  live: Record<string, LiveMessage>
  /** Bumped when a chat's stored copy changed (reply finished, title set) so views reload it. */
  version: Record<string, number>
  attach(): () => void
}

const schedule: (cb: () => void) => void =
  typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function'
    ? (cb) => window.requestAnimationFrame(() => cb())
    : (cb) => setTimeout(cb, 16)

export const useStream = create<StreamState>((set) => {
  // Deltas are buffered and applied at most once per frame to keep long replies smooth.
  let pending: StreamEvent[] = []
  let scheduled = false

  const flush = () => {
    scheduled = false
    const batch = pending
    pending = []
    set((state) => {
      const live = { ...state.live }
      // Only a finished reply or a new title changes what is stored on disk; keep the same
      // `version` object otherwise so subscribers (chat list reload) don't fire every frame.
      const changesDisk = batch.some((e) => e.type !== 'text-delta' && e.type !== 'reasoning-delta')
      const version = changesDisk ? { ...state.version } : state.version
      for (const e of batch) {
        const cur: LiveMessage = live[e.messageId] ?? { text: '', reasoning: '', status: 'streaming' }
        switch (e.type) {
          case 'text-delta':
            live[e.messageId] = { ...cur, text: cur.text + e.text }
            break
          case 'reasoning-delta':
            live[e.messageId] = { ...cur, reasoning: cur.reasoning + e.text }
            break
          case 'done':
          case 'stopped':
            live[e.messageId] = { ...cur, status: e.type }
            version[e.chatId] = (version[e.chatId] ?? 0) + 1
            break
          case 'error':
            live[e.messageId] = { ...cur, status: 'error', error: e.message }
            version[e.chatId] = (version[e.chatId] ?? 0) + 1
            break
          case 'title':
            version[e.chatId] = (version[e.chatId] ?? 0) + 1
            break
        }
      }
      return { live, version }
    })
  }

  return {
    live: {},
    version: {},
    attach() {
      return nobu().chat.onEvent((e) => {
        pending.push(e)
        if (!scheduled) {
          scheduled = true
          schedule(flush)
        }
      })
    }
  }
})
