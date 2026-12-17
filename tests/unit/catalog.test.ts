import { describe, expect, test } from 'vitest'
import type { ModelCapabilities, ProviderKind } from '@shared/types'
import { effectiveCapabilities } from '@shared/capabilities'
import { capabilitiesFor } from '../../src/main/providers/catalog'

const caps = (vision: boolean, tools: boolean, reasoning: boolean) => ({ vision, tools, reasoning })

const cases: [ProviderKind, string, Pick<ModelCapabilities, 'vision' | 'tools' | 'reasoning'>][] = [
  ['anthropic', 'claude-sonnet-4-5', caps(true, true, true)],
  ['openai', 'gpt-4o-mini', caps(true, true, false)],
  ['openai', 'o3', caps(true, true, true)],
  ['google', 'gemini-2.5-flash', caps(true, true, true)],
  ['ollama', 'llama3.2:3b', caps(false, true, false)],
  ['ollama', 'llava:7b', caps(true, false, false)],
  ['ollama', 'gemma4:e4b', caps(true, true, true)],
  ['openai-compatible', 'some-unknown-model', caps(false, false, false)]
]

describe('capability catalog', () => {
  test.each(cases)('%s / %s', (kind, modelId, expected) => {
    expect(capabilitiesFor(kind, modelId)).toMatchObject(expected)
  })

  test('OpenRouter-style ids match on the part after the slash', () => {
    expect(capabilitiesFor('openai-compatible', 'anthropic/claude-sonnet-4-5')).toMatchObject(caps(true, true, true))
  })

  test('user override wins over the catalog', () => {
    const m = { id: 'x', label: 'x', capabilities: caps(true, true, false), override: { tools: false } }
    expect(effectiveCapabilities(m)).toMatchObject(caps(true, false, false))
  })
})
