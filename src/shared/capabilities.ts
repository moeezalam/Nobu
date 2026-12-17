import type { ModelCapabilities, ModelInfo } from './types'

/** Catalog capabilities with the user's per-model overrides applied. */
export function effectiveCapabilities(m: ModelInfo): ModelCapabilities {
  return { ...m.capabilities, ...m.override }
}
