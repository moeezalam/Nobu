import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, test } from 'vitest'
import type { ProviderView } from '@shared/types'
import { ModelsPage } from '@renderer/settings/ModelsPage'
import { useProviders } from '@renderer/state/providers'
import { useSettings } from '@renderer/state/settings'
import { installFakeNobu, testSettings } from './fake-nobu'

const ollama: ProviderView = {
  id: 'ollama',
  kind: 'ollama',
  name: 'Ollama',
  baseURL: 'http://localhost:11434',
  enabled: true,
  hasKey: false,
  needsKey: false,
  models: [{ id: 'llava:7b', label: 'llava:7b', capabilities: { vision: true, tools: false, reasoning: false } }]
}
const openai: ProviderView = { id: 'openai', kind: 'openai', name: 'OpenAI', enabled: false, hasKey: false, needsKey: true, models: [] }

function setup(views: ProviderView[]) {
  const api = installFakeNobu({ providers: views })
  useSettings.setState({ settings: testSettings() })
  useProviders.setState({ views })
  render(
    <MemoryRouter>
      <ModelsPage />
    </MemoryRouter>
  )
  return { api, user: userEvent.setup() }
}

const card = (name: string) => screen.getByRole('region', { name })

beforeEach(() => {
  useProviders.setState({ views: [] })
})

describe('ModelsPage', () => {
  test('a failed connection test shows the exact error', async () => {
    const { api, user } = setup([ollama])
    api.providers.test.mockResolvedValueOnce({ ok: false, error: "Can't reach Ollama at http://localhost:11434" } as never)
    await user.click(within(card('Ollama')).getByRole('button', { name: 'Test connection' }))
    expect(await within(card('Ollama')).findByText("Can't reach Ollama at http://localhost:11434")).toBeTruthy()
  })

  test('saving a key sends it once and then only shows it masked', async () => {
    const { api, user } = setup([openai])
    api.providers.setKey.mockResolvedValueOnce([{ ...openai, hasKey: true }] as never)
    await user.type(within(card('OpenAI')).getByLabelText('OpenAI API key'), 'sk-x')
    await user.click(within(card('OpenAI')).getByRole('button', { name: 'Save key' }))
    await waitFor(() => expect(api.providers.setKey).toHaveBeenCalledWith('openai', 'sk-x'))
    expect(await within(card('OpenAI')).findByText('••••••••')).toBeTruthy()
    expect(within(card('OpenAI')).queryByDisplayValue('sk-x')).toBeNull()
  })

  test('toggling a capability saves an override', async () => {
    const { api, user } = setup([ollama])
    await user.click(within(card('Ollama')).getByRole('checkbox', { name: 'llava:7b vision' }))
    await waitFor(() => expect(api.providers.save).toHaveBeenCalled())
    const saved = (api.providers.save.mock.calls as unknown as [ProviderView][])[0]![0]
    expect(saved.models[0]!.override).toEqual({ vision: false })
  })
})
