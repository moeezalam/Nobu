import { beforeEach, describe, expect, test, vi } from 'vitest'
import type { StreamEvent } from '@shared/types'
import { useStream } from '@renderer/state/stream'
import { installFakeNobu } from './fake-nobu'

let send: (e: StreamEvent) => void

beforeEach(() => {
  const api = installFakeNobu()
  api.chat.onEvent.mockImplementation(((cb: (e: StreamEvent) => void) => {
    send = cb
    return () => {}
  }) as never)
  useStream.setState({ live: {}, version: {} })
  useStream.getState().attach()
})

const ids = { chatId: 'c1', messageId: 'm1' }

describe('useStream', () => {
  test('deltas accumulate and done marks the message finished', async () => {
    send({ ...ids, type: 'text-delta', text: 'a' })
    send({ ...ids, type: 'text-delta', text: 'b' })
    send({ ...ids, type: 'text-delta', text: 'c' })
    send({ ...ids, type: 'done' })
    await vi.waitFor(() => expect(useStream.getState().live['m1']).toMatchObject({ text: 'abc', status: 'done' }))
  })

  test('an error is stored with its message', async () => {
    send({ ...ids, type: 'text-delta', text: 'partial' })
    send({ ...ids, type: 'error', message: 'Provider exploded' })
    await vi.waitFor(() =>
      expect(useStream.getState().live['m1']).toMatchObject({ text: 'partial', status: 'error', error: 'Provider exploded' })
    )
  })

  test('text deltas alone do not change the version map (no chat-list reloads per frame)', async () => {
    const before = useStream.getState().version
    send({ ...ids, type: 'text-delta', text: 'a' })
    await vi.waitFor(() => expect(useStream.getState().live['m1']?.text).toBe('a'))
    send({ ...ids, type: 'text-delta', text: 'b' })
    await vi.waitFor(() => expect(useStream.getState().live['m1']?.text).toBe('ab'))
    expect(useStream.getState().version).toBe(before)
  })

  test('finishing a reply bumps the chat version so views reload', async () => {
    const before = useStream.getState().version['c1'] ?? 0
    send({ ...ids, type: 'stopped' })
    await vi.waitFor(() => expect(useStream.getState().version['c1']).toBe(before + 1))
  })
})
