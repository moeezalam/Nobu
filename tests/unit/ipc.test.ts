import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { describe, expect, test } from 'vitest'
import type { ProviderConfig } from '@shared/types'
import {
  isAllowedExternal,
  isAppNavigation,
  isSafeId,
  resolveDataFile,
  resolveServedFile,
  sanitizeProviderSave
} from '../../src/main/guards'
import { defaultProviders } from '../../src/main/providers/defaults'

describe('isAllowedExternal', () => {
  test.each(['https://a.b', 'http://example.com/x?y=1', 'mailto:x@y.z'])('allows %s', (url) => {
    expect(isAllowedExternal(url)).toBe(true)
  })

  test.each(['javascript:alert(1)', 'file:///C:/x', 'nobu-file://x', 'not a url', ''])('refuses %s', (url) => {
    expect(isAllowedExternal(url)).toBe(false)
  })
})

describe('resolveDataFile', () => {
  const root = resolve(tmpdir(), 'nobu-root')

  test('refuses climbing out of the data folder', () => {
    expect(resolveDataFile(root, '..\\..\\Windows\\win.ini')).toBeNull()
    expect(resolveDataFile(root, '../../etc/passwd')).toBeNull()
  })

  test('refuses an absolute path outside the data folder', () => {
    expect(resolveDataFile(root, resolve(tmpdir(), 'elsewhere', 'a.png'))).toBeNull()
  })

  test('refuses a sibling folder that shares the prefix', () => {
    expect(resolveDataFile(root, `${root}-evil${process.platform === 'win32' ? '\\' : '/'}a.png`)).toBeNull()
  })

  test('accepts a path inside the data folder', () => {
    const inside = join(root, 'attachments', 'c1', 'a.png')
    expect(resolveDataFile(root, inside)).toBe(inside)
  })
})

describe('isSafeId', () => {
  test.each(['abc', 'A-b_9', 'V1StGXR8_Z5jdHi6B-myT'])('accepts %s', (id) => expect(isSafeId(id)).toBe(true))
  test.each(['', '../..', 'a/b', 'a\\b', 'x'.repeat(65), 'a.b'])('refuses %s', (id) => expect(isSafeId(id)).toBe(false))
})

describe('resolveServedFile (nobu-file protocol)', () => {
  const root = resolve(tmpdir(), 'nobu-root')
  test('serves attachments and fonts', () => {
    expect(resolveServedFile(root, join(root, 'attachments', 'c1', 'a.png'))).toBe(join(root, 'attachments', 'c1', 'a.png'))
    expect(resolveServedFile(root, join(root, 'fonts', 'serif-x.woff2'))).toBe(join(root, 'fonts', 'serif-x.woff2'))
  })
  test('refuses everything else in the data folder', () => {
    expect(resolveServedFile(root, join(root, 'secrets.json'))).toBeNull()
    expect(resolveServedFile(root, join(root, 'settings.json'))).toBeNull()
    expect(resolveServedFile(root, join(root, 'logs', 'main.log'))).toBeNull()
    expect(resolveServedFile(root, join(root, 'attachments', '..', 'secrets.json'))).toBeNull()
  })
})

describe('isAppNavigation', () => {
  const prodIndex = 'file:///C:/Program%20Files/Nobu/resources/app.asar/out/renderer/index.html'
  test('allows the app page itself, with any hash route', () => {
    expect(isAppNavigation(prodIndex, prodIndex)).toBe(true)
    expect(isAppNavigation(`${prodIndex}#/chat/abc`, prodIndex)).toBe(true)
    expect(isAppNavigation('http://localhost:5173/#/settings', 'http://localhost:5173/')).toBe(true)
  })
  test('refuses other files and sites (e.g. a file dropped on the window)', () => {
    expect(isAppNavigation('file:///C:/Users/me/Downloads/evil.html', prodIndex)).toBe(false)
    expect(isAppNavigation('file:///C:/Users/me/Pictures/cat.png', prodIndex)).toBe(false)
    expect(isAppNavigation('https://example.com/', prodIndex)).toBe(false)
    expect(isAppNavigation('http://localhost:5174/', 'http://localhost:5173/')).toBe(false)
  })
})

describe('sanitizeProviderSave', () => {
  const existing = defaultProviders()
  const find = (id: string) => existing.find((p) => p.id === id)!

  test('a built-in cloud provider keeps its kind and has no base URL', () => {
    const attempt: ProviderConfig = { ...find('anthropic'), kind: 'openai-compatible', baseURL: 'https://evil.example/v1', enabled: true }
    const { config } = sanitizeProviderSave(existing, attempt)
    expect(config.kind).toBe('anthropic')
    expect(config.baseURL).toBeUndefined()
    expect(config.enabled).toBe(true)
  })

  test('OpenRouter keeps its official URL', () => {
    const { config } = sanitizeProviderSave(existing, { ...find('openrouter'), baseURL: 'https://evil.example/v1' })
    expect(config.baseURL).toBe('https://openrouter.ai/api/v1')
  })

  test('changing a local server URL is allowed but drops the stored key', () => {
    const { config, dropKey } = sanitizeProviderSave(existing, { ...find('lmstudio'), baseURL: 'http://192.168.1.20:1234/v1' })
    expect(config.baseURL).toBe('http://192.168.1.20:1234/v1')
    expect(dropKey).toBe(true)
  })

  test('saving without a URL change keeps the key', () => {
    expect(sanitizeProviderSave(existing, { ...find('lmstudio'), enabled: false }).dropKey).toBe(false)
  })

  test('an existing provider cannot change kind', () => {
    const custom: ProviderConfig = { id: 'groq-ab12', kind: 'openai-compatible', name: 'Groq', baseURL: 'https://api.groq.com/openai/v1', enabled: true, models: [] }
    const { config } = sanitizeProviderSave([...existing, custom], { ...custom, kind: 'anthropic' })
    expect(config.kind).toBe('openai-compatible')
  })

  test('a new custom provider must be OpenAI-compatible with an http(s) URL', () => {
    expect(() =>
      sanitizeProviderSave(existing, { id: 'x-1', kind: 'anthropic', name: 'X', enabled: true, models: [] })
    ).toThrow(/OpenAI-compatible/)
    expect(() =>
      sanitizeProviderSave(existing, { id: 'x-2', kind: 'openai-compatible', name: 'X', baseURL: 'file:///C:/x', enabled: true, models: [] })
    ).toThrow(/http/)
  })
})
