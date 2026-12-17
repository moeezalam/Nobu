import type { LanguageModelV4StreamPart } from '@ai-sdk/provider'
import { simulateReadableStream } from 'ai'
import { MockLanguageModelV4 } from 'ai/test'

const usage = {
  inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 1, text: 1, reasoning: undefined }
}
const finishReason = { unified: 'stop' as const, raw: undefined }

export interface MockOptions {
  /** Insert a provider error after this many text deltas. */
  failAfter?: number
  /** Delay between stream chunks. */
  delayMs?: number
  /** Text returned by generateText (title generation). */
  title?: string
  /** Make generateText fail. */
  titleFails?: boolean
  /** Delay before generateText answers. */
  titleDelayMs?: number
}

export function mockModel(deltas: string[], opts: MockOptions = {}): MockLanguageModelV4 {
  return new MockLanguageModelV4({
    doGenerate: async () => {
      if (opts.titleDelayMs) await new Promise((r) => setTimeout(r, opts.titleDelayMs))
      if (opts.titleFails) throw new Error('title failed')
      return { content: [{ type: 'text', text: opts.title ?? 'Mock title' }], finishReason, usage, warnings: [] }
    },
    doStream: async () => {
      const chunks: LanguageModelV4StreamPart[] = [{ type: 'text-start', id: 't' }]
      deltas.forEach((delta, i) => {
        if (opts.failAfter !== undefined && i === opts.failAfter) chunks.push({ type: 'error', error: new Error('boom') })
        chunks.push({ type: 'text-delta', id: 't', delta })
      })
      chunks.push({ type: 'text-end', id: 't' }, { type: 'finish', finishReason, usage })
      if (opts.failAfter !== undefined) {
        // Stop the stream right after the error, as a dropped connection would.
        chunks.splice(chunks.findIndex((c) => c.type === 'error') + 1)
      }
      return { stream: simulateReadableStream({ chunks, chunkDelayInMs: opts.delayMs ?? 0 }) }
    }
  })
}
