import type { Message } from './types'

/** Messages from the root down to `leafId`, inclusive. */
export function activePath(messages: Message[], leafId: string | null): Message[] {
  if (leafId === null) return []
  const byId = new Map(messages.map((m) => [m.id, m]))
  const path: Message[] = []
  let current = byId.get(leafId)
  while (current) {
    path.push(current)
    current = current.parentId === null ? undefined : byId.get(current.parentId)
  }
  return path.reverse()
}

/** Messages sharing `id`'s parent (including `id` itself), oldest first. */
export function siblings(messages: Message[], id: string): Message[] {
  const target = messages.find((m) => m.id === id)
  if (!target) return []
  return messages
    .filter((m) => m.parentId === target.parentId)
    .sort((a, b) => a.createdAt - b.createdAt)
}

/** Follows the newest child repeatedly, starting at `fromId`. */
export function latestLeaf(messages: Message[], fromId: string): string {
  let current = fromId
  for (;;) {
    const children = messages.filter((m) => m.parentId === current)
    if (children.length === 0) return current
    current = children.reduce((a, b) => (b.createdAt > a.createdAt ? b : a)).id
  }
}
