import type { LanguageModelV4CallOptions, LanguageModelV4StreamPart } from '@ai-sdk/provider'
import { simulateReadableStream } from 'ai'
import { MockLanguageModelV4 } from 'ai/test'

/** Offline model for tests and demos. Only registered when NOBU_MOCK_PROVIDER=1. */

const usage = {
  inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 1, text: 1, reasoning: undefined }
}
const finishReason = { unified: 'stop' as const, raw: undefined }

function lastUserText(options: LanguageModelV4CallOptions): string {
  for (let i = options.prompt.length - 1; i >= 0; i--) {
    const m = options.prompt[i]!
    if (m.role !== 'user') continue
    return m.content
      .map((p) => (p.type === 'text' ? p.text : ''))
      .join('')
      .trim()
  }
  return ''
}

export function createMockModel(): MockLanguageModelV4 {
  return new MockLanguageModelV4({
    provider: 'mock',
    modelId: 'mock-echo',
    doGenerate: async () => ({
      content: [{ type: 'text', text: 'Mock chat' }],
      finishReason,
      usage,
      warnings: []
    }),
    doStream: async (options) => {
      const reply = `Echo: ${lastUserText(options)}`
      const thirds = [0, 1, 2].map((i) => reply.slice(Math.floor((i * reply.length) / 3), Math.floor(((i + 1) * reply.length) / 3)))
      const wantsReasoning = (options.providerOptions?.['mock'] as { reasoning?: boolean } | undefined)?.reasoning === true
      const chunks: LanguageModelV4StreamPart[] = [
        ...(wantsReasoning
          ? ([
              { type: 'reasoning-start', id: 'r1' },
              { type: 'reasoning-delta', id: 'r1', delta: 'thinking…' },
              { type: 'reasoning-end', id: 'r1' }
            ] as LanguageModelV4StreamPart[])
          : []),
        { type: 'text-start', id: 't1' },
        ...thirds.map((delta): LanguageModelV4StreamPart => ({ type: 'text-delta', id: 't1', delta })),
        { type: 'text-end', id: 't1' },
        { type: 'finish', finishReason, usage }
      ]
      return { stream: simulateReadableStream({ chunks, chunkDelayInMs: 30 }) }
    }
  })
}
