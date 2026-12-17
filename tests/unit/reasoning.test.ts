import { describe, expect, test } from 'vitest'
import { reasoningOptions } from '../../src/main/providers/reasoning'

describe('reasoningOptions', () => {
  test('off sends nothing', () => {
    expect(reasoningOptions('ollama', false)).toBeUndefined()
  })

  test('Ollama thinking is requested through reasoning_effort', () => {
    expect(reasoningOptions('ollama', true)).toEqual({ ollama: { reasoningEffort: 'medium' } })
  })

  test('Anthropic thinking keeps its budget', () => {
    expect(reasoningOptions('anthropic', true)).toEqual({ anthropic: { thinking: { type: 'enabled', budgetTokens: 8000 } } })
  })
})
