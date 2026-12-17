import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, test } from 'vitest'
import type { ProviderView } from '@shared/types'
import { ModelPicker } from '@renderer/components/ModelPicker'
import { installFakeNobu } from './fake-nobu'

const provider = (id: string, name: string, enabled: boolean, models: ProviderView['models']): ProviderView => ({
  id,
  kind: 'ollama',
  name,
  enabled,
  hasKey: false,
  needsKey: false,
  models
})
const model = (id: string, vision = false) => ({ id, label: id, capabilities: { vision, tools: true, reasoning: false } })

function open(providers: ProviderView[]) {
  installFakeNobu({ providers })
  const user = userEvent.setup()
  render(
    <MemoryRouter>
      <ModelPicker value={null} providers={providers} onChange={() => {}} />
    </MemoryRouter>
  )
  return user.click(screen.getByRole('button', { name: /model/i }))
}

describe('ModelPicker', () => {
  test('only enabled providers with models are listed', async () => {
    await open([provider('ollama', 'Ollama', true, [model('llama3.2:3b'), model('llava:7b', true)]), provider('openai', 'OpenAI', false, [model('gpt-4o')])])
    expect(await screen.findByText('Ollama')).toBeTruthy()
    expect(screen.queryByText('OpenAI')).toBeNull()
  })

  test('vision models carry a Vision badge', async () => {
    await open([provider('ollama', 'Ollama', true, [model('llava:7b', true)])])
    expect(await screen.findByText('Vision')).toBeTruthy()
  })

  test('with no models it points to the Models settings', async () => {
    await open([provider('ollama', 'Ollama', true, [])])
    expect(await screen.findByText('No models yet')).toBeTruthy()
    // Inside a menu the link is announced as a menu item, but it is still a real link.
    const item = screen.getByRole('menuitem', { name: 'Set up models' })
    expect(item.closest('a')!.getAttribute('href')).toBe('/settings/models')
  })
})
