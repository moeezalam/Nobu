import { create } from 'zustand'
import type { DeepPartial, Settings } from '@shared/types'
import { nobu } from '../lib/api'
import { applyFonts, applyScale, applyTheme } from '../lib/theme'

let stopTheme: () => void = () => {}

function apply(s: Settings): void {
  stopTheme()
  stopTheme = applyTheme(s.appearance.theme)
  applyScale(s.appearance.uiScale)
  applyFonts(s.appearance.chatFont, s.appearance.customFonts, (p) => nobu().files.fileUrl(p))
}

interface SettingsState {
  settings: Settings | null
  load(): Promise<void>
  update(patch: DeepPartial<Settings>): Promise<void>
  /** Replace local copy after an API call that already saved (e.g. font import). */
  replace(s: Settings): void
}

export const useSettings = create<SettingsState>((set) => ({
  settings: null,
  async load() {
    const s = await nobu().settings.get()
    apply(s)
    set({ settings: s })
  },
  async update(patch) {
    const s = await nobu().settings.update(patch)
    apply(s)
    set({ settings: s })
  },
  replace(s) {
    apply(s)
    set({ settings: s })
  }
}))
