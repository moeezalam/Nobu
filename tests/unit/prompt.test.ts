import { describe, expect, test } from 'vitest'
import type { Chat } from '@shared/types'
import { buildInstructions } from '../../src/main/chat/prompt'
import { defaultSettings } from '../../src/main/store/settings-store'

const chat = (instructions = ''): Chat => ({
  id: 'c',
  title: 'New chat',
  createdAt: 0,
  updatedAt: 0,
  mode: 'chat',
  pinned: false,
  modelRef: null,
  instructions,
  reasoning: false,
  messages: [],
  activeLeafId: null
})

describe('buildInstructions', () => {
  test('defaults give exactly the base prompt', () => {
    const s = defaultSettings()
    expect(buildInstructions(s, chat())).toBe(s.baseSystemPrompt)
  })

  test('name and personal instructions follow the base prompt', () => {
    const s = defaultSettings()
    s.personalInstructions = 'Be brief'
    s.profile.callName = 'Moe'
    const out = buildInstructions(s, chat())
    expect(out.indexOf("The user's name is Moe.")).toBeGreaterThan(out.indexOf(s.baseSystemPrompt))
    expect(out.indexOf("The user's name is Moe.")).toBeLessThan(out.indexOf('<personal_instructions>'))
    expect(out).toContain('<personal_instructions>\nBe brief\n</personal_instructions>')
  })

  test('full name is used when no call name is set', () => {
    const s = defaultSettings()
    s.profile.fullName = 'Moeez Example'
    expect(buildInstructions(s, chat())).toContain("The user's name is Moeez Example.")
  })

  test('chat instructions come last', () => {
    const s = defaultSettings()
    s.personalInstructions = 'Be brief'
    const out = buildInstructions(s, chat('Answer in French'))
    expect(out.endsWith('<chat_instructions>\nAnswer in French\n</chat_instructions>')).toBe(true)
  })
})
