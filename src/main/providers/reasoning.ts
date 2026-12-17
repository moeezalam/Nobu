import type { ProviderKind } from '@shared/types'

/**
 * `providerOptions` for streamText when "extended thinking" is on.
 * Keys checked against the installed SDK types on 2026-12-18:
 * anthropic `thinking: { type: 'enabled', budgetTokens }`, openai `reasoningEffort` / `reasoningSummary`,
 * google `thinkingConfig: { includeThoughts }`, ollama (openai-compatible) `reasoningEffort`.
 */
export function reasoningOptions(kind: ProviderKind, enabled: boolean): Record<string, Record<string, unknown>> | undefined {
  if (!enabled) return undefined
  switch (kind) {
    case 'anthropic':
      return { anthropic: { thinking: { type: 'enabled', budgetTokens: 8000 } } }
    case 'openai':
      return { openai: { reasoningEffort: 'medium', reasoningSummary: 'auto' } }
    case 'google':
      return { google: { thinkingConfig: { includeThoughts: true } } }
    case 'ollama':
      // Ollama's OpenAI-compatible endpoint maps `reasoning_effort` to thinking (docs.ollama.com, 2026-12-18).
      return { ollama: { reasoningEffort: 'medium' } }
    case 'mock':
      return { mock: { reasoning: true } }
    default:
      return undefined
  }
}
