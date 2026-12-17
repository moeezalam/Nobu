import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { dataPaths, type DataPaths } from '../../src/main/paths'
import { defaultSettings, SettingsStore } from '../../src/main/store/settings-store'

let root: string
let paths: DataPaths

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'nobu-settings-'))
  paths = dataPaths(root)
})

afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

describe('SettingsStore', () => {
  test('missing file gives the defaults', async () => {
    expect(await new SettingsStore(paths).get()).toEqual(defaultSettings())
  })

  test('update deep-merges and persists', async () => {
    const store = new SettingsStore(paths)
    const updated = await store.update({ appearance: { theme: 'dark' } })
    expect(updated.appearance.theme).toBe('dark')
    expect(updated.appearance.chatFont).toBe('default')
    expect((await new SettingsStore(paths).get()).appearance.theme).toBe('dark')
  })

  test('concurrent updates both land', async () => {
    const store = new SettingsStore(paths)
    await Promise.all([store.update({ notifications: false }), store.update({ personalInstructions: 'x' })])
    const s = await new SettingsStore(paths).get()
    expect(s.notifications).toBe(false)
    expect(s.personalInstructions).toBe('x')
  })

  test('fields missing from an older file are filled with defaults', async () => {
    const { notifications: _dropped, ...partial } = defaultSettings()
    await writeFile(paths.settings, JSON.stringify({ ...partial, personalInstructions: 'Be brief' }))
    const s = await new SettingsStore(paths).get()
    expect(s.notifications).toBe(true)
    expect(s.personalInstructions).toBe('Be brief')
  })

  test('defaults seed the six providers with local ones enabled', () => {
    const providers = defaultSettings().providers
    expect(providers.map((p) => p.id)).toEqual(['anthropic', 'openai', 'google', 'openrouter', 'ollama', 'lmstudio'])
    expect(providers.filter((p) => p.enabled).map((p) => p.id)).toEqual(['ollama', 'lmstudio'])
    expect(providers.find((p) => p.id === 'ollama')!.baseURL).toBe('http://localhost:11434')
  })
})
