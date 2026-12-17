import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, test } from 'vitest'
import type { ProviderView } from '@shared/types'
import { Composer } from '@renderer/components/Composer'
import { useProviders } from '@renderer/state/providers'
import { useSettings } from '@renderer/state/settings'
import { fakeChat, installFakeNobu, testSettings } from './fake-nobu'

const ref = { providerId: 'ollama', modelId: 'llama3.2:3b' }
const ollama: ProviderView = {
  id: 'ollama',
  kind: 'ollama',
  name: 'Ollama',
  enabled: true,
  hasKey: false,
  needsKey: false,
  models: [{ id: 'llama3.2:3b', label: 'llama3.2:3b', capabilities: { vision: false, tools: true, reasoning: false } }]
}

function setup(busy = false) {
  const api = installFakeNobu({ providers: [ollama] })
  useSettings.setState({ settings: testSettings() })
  useProviders.setState({ views: [ollama] })
  render(
    <MemoryRouter>
      <Composer chat={fakeChat('c1', { modelRef: ref })} parentId={null} busy={busy} onSent={() => {}} />
    </MemoryRouter>
  )
  return { api, user: userEvent.setup(), box: screen.getByRole('textbox', { name: 'Message' }) }
}

beforeEach(() => {
  useProviders.setState({ views: [] })
})

describe('Composer', () => {
  test('Enter sends the text once', async () => {
    const { api, user, box } = setup()
    await user.type(box, 'hi{Enter}')
    await waitFor(() => expect(api.chat.send).toHaveBeenCalledTimes(1))
    expect(api.chat.send).toHaveBeenCalledWith({ chatId: 'c1', parentId: null, parts: [{ type: 'text', text: 'hi' }], modelRef: ref })
  })

  test('Shift+Enter adds a newline instead of sending', async () => {
    const { api, user, box } = setup()
    await user.type(box, 'hi{Shift>}{Enter}{/Shift}there')
    expect(api.chat.send).not.toHaveBeenCalled()
    expect((box as HTMLTextAreaElement).value).toBe('hi\nthere')
  })

  test('Enter while composing with an IME does not send', async () => {
    const { api, box } = setup()
    fireEvent.change(box, { target: { value: 'にほん' } })
    fireEvent.compositionStart(box)
    fireEvent.keyDown(box, { key: 'Enter' })
    fireEvent.compositionEnd(box)
    expect(api.chat.send).not.toHaveBeenCalled()
  })

  test('whitespace-only text does not send', async () => {
    const { api, user, box } = setup()
    await user.type(box, '   {Enter}')
    expect(api.chat.send).not.toHaveBeenCalled()
  })

  test('the + menu offers "Add files or photos" with its shortcut and opens the picker', async () => {
    const { api, user } = setup()
    await user.click(screen.getByRole('button', { name: 'Add files and more' }))
    const item = await screen.findByRole('menuitem', { name: /Add files or photos/ })
    expect(item.textContent).toContain('Ctrl+U')
    await user.click(item)
    await waitFor(() => expect(api.files.pickAttachments).toHaveBeenCalledWith('c1'))
  })

  test('Ctrl+U opens the file picker', async () => {
    const { api, user, box } = setup()
    box.focus()
    await user.keyboard('{Control>}u{/Control}')
    await waitFor(() => expect(api.files.pickAttachments).toHaveBeenCalledWith('c1'))
  })

  test('picking another model in an existing chat is used for the next send', async () => {
    const two: ProviderView = {
      ...ollama,
      models: [...ollama.models, { id: 'qwen3:4b', label: 'qwen3:4b', capabilities: { vision: false, tools: true, reasoning: true } }]
    }
    const api = installFakeNobu({ providers: [two] })
    useSettings.setState({ settings: testSettings() })
    useProviders.setState({ views: [two] })
    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <Composer chat={fakeChat('c1', { modelRef: ref })} parentId={null} busy={false} onSent={() => {}} />
      </MemoryRouter>
    )
    await user.click(screen.getByRole('button', { name: 'Model: llama3.2:3b' }))
    await user.click(await screen.findByRole('menuitem', { name: /qwen3:4b/ }))
    expect(screen.getByRole('button', { name: 'Model: qwen3:4b' })).toBeTruthy()
    await user.type(screen.getByRole('textbox', { name: 'Message' }), 'hi{Enter}')
    await waitFor(() => expect(api.chat.send).toHaveBeenCalledTimes(1))
    expect(api.chat.send.mock.calls[0]).toEqual([
      { chatId: 'c1', parentId: null, parts: [{ type: 'text', text: 'hi' }], modelRef: { providerId: 'ollama', modelId: 'qwen3:4b' } }
    ])
  })

  test('while streaming the button stops the reply', async () => {
    const { api, user } = setup(true)
    await user.click(screen.getByRole('button', { name: 'Stop' }))
    expect(api.chat.stop).toHaveBeenCalledWith('c1')
  })
})
