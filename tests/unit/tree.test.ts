import { describe, expect, test } from 'vitest'
import type { Message } from '@shared/types'
import { activePath, latestLeaf, siblings } from '@shared/tree'

function msg(id: string, role: Message['role'], parentId: string | null, createdAt: number): Message {
  return { id, role, parentId, parts: [{ type: 'text', text: id }], createdAt }
}

// u1 → a1 (first answer), u1 → a2 (regenerated, newer), a2 → u2
const messages: Message[] = [
  msg('u1', 'user', null, 1),
  msg('a1', 'assistant', 'u1', 2),
  msg('a2', 'assistant', 'u1', 3),
  msg('u2', 'user', 'a2', 4)
]

describe('message tree', () => {
  test('activePath walks from root to the leaf', () => {
    expect(activePath(messages, 'u2').map((m) => m.id)).toEqual(['u1', 'a2', 'u2'])
  })

  test('activePath with no leaf is empty', () => {
    expect(activePath(messages, null)).toEqual([])
  })

  test('siblings share a parent, oldest first', () => {
    expect(siblings(messages, 'a1').map((m) => m.id)).toEqual(['a1', 'a2'])
  })

  test('latestLeaf follows the newest child down', () => {
    expect(latestLeaf(messages, 'u1')).toBe('u2')
  })
})
