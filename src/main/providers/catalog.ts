import type { ModelCapabilities, ProviderKind } from '@shared/types'

type Caps = Pick<ModelCapabilities, 'vision' | 'tools' | 'reasoning'>

const caps = (vision: boolean, tools: boolean, reasoning: boolean): Caps => ({ vision, tools, reasoning })
const TEXT_ONLY = caps(false, false, false)

/**
 * Known model families, first match wins. Ids are matched without any
 * "vendor/" prefix (OpenRouter style), case-insensitively.
 * Unknown models fall back to text-only; users can override per model.
 */
const FAMILIES: { match: RegExp; caps: Caps }[] = [
  { match: /^claude-(3-7|(opus|sonnet|haiku)-[4-9]|[4-9])/, caps: caps(true, true, true) },
  { match: /^claude-3/, caps: caps(true, true, false) },
  { match: /^(o[1-9])(-|$)/, caps: caps(true, true, true) },
  { match: /^gpt-5/, caps: caps(true, true, true) },
  { match: /^gpt-4(o|\.1)/, caps: caps(true, true, false) },
  { match: /^gpt-4/, caps: caps(false, true, false) },
  { match: /^gemini-(2\.5|[3-9])/, caps: caps(true, true, true) },
  { match: /^gemini/, caps: caps(true, true, false) },
  { match: /^gemma-?4/, caps: caps(true, true, true) },
  { match: /^gemma-?3/, caps: caps(true, false, false) },
  { match: /(llava|bakllava|moondream|-vl\b|vision)/, caps: caps(true, false, false) },
  { match: /^(deepseek-r1|qwq|qwen3)/, caps: caps(false, true, true) },
  { match: /^(llama3\.[1-9]|llama-3\.[1-9]|qwen2\.5|mistral|mixtral|command-r|granite3|deepseek-v3)/, caps: caps(false, true, false) }
]

export function capabilitiesFor(_kind: ProviderKind, modelId: string): ModelCapabilities {
  const id = (modelId.split('/').pop() ?? modelId).toLowerCase()
  const family = FAMILIES.find((f) => f.match.test(id))
  return { ...(family ? family.caps : TEXT_ONLY) }
}
