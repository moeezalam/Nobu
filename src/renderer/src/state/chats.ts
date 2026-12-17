import { create } from 'zustand'
import type { ChatSummary } from '@shared/types'
import { nobu } from '../lib/api'

interface ChatsState {
  summaries: ChatSummary[]
  refresh(): Promise<void>
  create(): Promise<string>
  rename(id: string, title: string): Promise<void>
  togglePin(id: string): Promise<void>
  remove(id: string): Promise<void>
}

export const useChats = create<ChatsState>((set, get) => ({
  summaries: [],
  async refresh() {
    set({ summaries: await nobu().chats.list() })
  },
  async create() {
    const chat = await nobu().chats.create()
    await get().refresh()
    return chat.id
  },
  async rename(id, title) {
    if (!title.trim()) return
    await nobu().chats.update(id, { title })
    await get().refresh()
  },
  async togglePin(id) {
    const current = get().summaries.find((s) => s.id === id)
    await nobu().chats.update(id, { pinned: !current?.pinned })
    await get().refresh()
  },
  async remove(id) {
    await nobu().chats.delete(id)
    set({ summaries: get().summaries.filter((s) => s.id !== id) })
  }
}))
