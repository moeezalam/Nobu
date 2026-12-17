import { describe, expect, test } from 'vitest'
import type { Message, ModelCapabilities } from '@shared/types'
import { toModelMessages } from '../../src/main/chat/to-model-messages'

const caps = (vision: boolean): ModelCapabilities => ({ vision, tools: false, reasoning: false })
const bytes = new Uint8Array([1, 2, 3])
const readFile = async () => bytes

const user = (parts: Message['parts']): Message => ({ id: 'u', role: 'user', parentId: null, createdAt: 1, parts })

describe('toModelMessages', () => {
  test('image for a non-vision model becomes a note', async () => {
    const [m] = await toModelMessages([user([{ type: 'image', mediaType: 'image/png', path: 'C:/data/a/cat.png' }])], caps(false), readFile)
    expect(JSON.stringify(m!.content)).toContain(`can't read images`)
    expect(JSON.stringify(m!.content)).toContain('cat.png')
  })

  test('image for a vision model is sent as an image part', async () => {
    const [m] = await toModelMessages([user([{ type: 'image', mediaType: 'image/png', path: 'C:/data/a/cat.png' }])], caps(true), readFile)
    expect(m!.content).toEqual([{ type: 'image', image: bytes, mediaType: 'image/png' }])
  })

  test('file parts are wrapped with their name', async () => {
    const [m] = await toModelMessages([user([{ type: 'file', name: 'notes.md', mediaType: 'text/markdown', text: '# hi' }])], caps(false), readFile)
    expect(m!.content).toEqual([{ type: 'text', text: '<file name="notes.md">\n# hi\n</file>' }])
  })

  test('reasoning is dropped and failed empty replies are skipped', async () => {
    const out = await toModelMessages(
      [
        user([{ type: 'text', text: 'hi' }]),
        { id: 'a1', role: 'assistant', parentId: 'u', createdAt: 2, status: 'error', error: 'x', parts: [] },
        { id: 'a2', role: 'assistant', parentId: 'u', createdAt: 3, status: 'done', parts: [{ type: 'reasoning', text: 'hmm' }, { type: 'text', text: 'Hello' }] }
      ],
      caps(false),
      readFile
    )
    expect(out).toEqual([
      { role: 'user', content: [{ type: 'text', text: 'hi' }] },
      { role: 'assistant', content: 'Hello' }
    ])
  })
})
