import { create } from 'zustand'
import type { ProviderView } from '@shared/types'
import { nobu } from '../lib/api'

interface ProvidersState {
  views: ProviderView[]
  load(): Promise<void>
  set(views: ProviderView[]): void
}

export const useProviders = create<ProvidersState>((set) => ({
  views: [],
  async load() {
    set({ views: await nobu().providers.list() })
  },
  set(views) {
    set({ views })
  }
}))

/** Providers whose models can be picked right now. */
export function usableProviders(views: ProviderView[]): ProviderView[] {
  return views.filter((p) => p.enabled && p.models.length > 0 && (!p.needsKey || p.hasKey))
}
