import type { NobuApi } from '@shared/api'

declare global {
  interface Window {
    nobu: NobuApi
  }
}

/** Typed handle to the main-process API exposed by the preload script. */
export const nobu = (): NobuApi => window.nobu
