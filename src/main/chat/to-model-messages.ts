import { basename } from 'node:path'
import type { ModelMessage } from 'ai'
import type { Message, ModelCapabilities } from '@shared/types'

type UserPart = { type: 'text'; text: string } | { type: 'image'; image: Uint8Array; mediaType: string }

export async function toModelMessages(
  path: Message[],
  caps: ModelCapabilities,
  readFile: (p: string) => Promise<Uint8Array>
): Promise<ModelMessage[]> {
  const out: ModelMessage[] = []
  for (const m of path) {
    if (m.role === 'assistant') {
      const text = m.parts
        .filter((p) => p.type === 'text')
        .map((p) => p.text)
        .join('')
      if (!text) continue // failed or stopped before any text
      out.push({ role: 'assistant', content: text })
      continue
    }
    const content: UserPart[] = []
    for (const p of m.parts) {
      if (p.type === 'text') content.push({ type: 'text', text: p.text })
      else if (p.type === 'file') content.push({ type: 'text', text: `<file name="${p.name}">\n${p.text}\n</file>` })
      else if (p.type === 'image') {
        if (caps.vision) content.push({ type: 'image', image: await readFile(p.path), mediaType: p.mediaType })
        else content.push({ type: 'text', text: `[Image "${basename(p.path)}" omitted: this model can't read images]` })
      }
    }
    out.push({ role: 'user', content })
  }
  return out
}
