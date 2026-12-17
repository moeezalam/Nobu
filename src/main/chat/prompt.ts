import type { Chat, Settings } from '@shared/types'

/**
 * System instructions, in spec 7.6 order. Phase 1 covers base prompt,
 * personal instructions and per-chat instructions; later phases insert
 * memory, project and folder sections between personal and chat.
 */
export function buildInstructions(s: Settings, chat: Chat): string {
  const sections: string[] = [s.baseSystemPrompt.trim()]

  const name = s.profile.callName.trim() || s.profile.fullName.trim()
  const personal: string[] = []
  if (name) personal.push(`The user's name is ${name}.`)
  if (s.personalInstructions.trim()) {
    personal.push(`<personal_instructions>\n${s.personalInstructions.trim()}\n</personal_instructions>`)
  }
  if (personal.length) sections.push(personal.join('\n'))

  if (chat.instructions.trim()) {
    sections.push(`<chat_instructions>\n${chat.instructions.trim()}\n</chat_instructions>`)
  }
  return sections.filter(Boolean).join('\n\n')
}
