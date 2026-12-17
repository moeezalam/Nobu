import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { SecretStore, type Encryptor } from '../../src/main/secrets'

// Reversible fake: reverses the string. Enough to prove plaintext never hits disk.
const fakeEncryptor = (available = true): Encryptor => ({
  isAvailable: () => available,
  encrypt: (s) => Buffer.from([...s].reverse().join(''), 'utf8'),
  decrypt: (b) => [...b.toString('utf8')].reverse().join('')
})

let root: string
let file: string

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'nobu-secrets-'))
  file = join(root, 'secrets.json')
})

afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

describe('SecretStore', () => {
  test('round-trips a value without writing plaintext', async () => {
    const store = new SecretStore(file, fakeEncryptor())
    await store.set('provider/openai', 'sk-test-123')
    expect(await store.get('provider/openai')).toBe('sk-test-123')
    expect(await new SecretStore(file, fakeEncryptor()).has('provider/openai')).toBe(true)
    expect(await readFile(file, 'utf8')).not.toContain('sk-test-123')
  })

  test('setting null removes the value', async () => {
    const store = new SecretStore(file, fakeEncryptor())
    await store.set('provider/openai', 'sk-test-123')
    await store.set('provider/openai', null)
    expect(await store.get('provider/openai')).toBeNull()
    expect(await store.has('provider/openai')).toBe(false)
  })

  test('concurrent sets both land', async () => {
    const store = new SecretStore(file, fakeEncryptor())
    await Promise.all([store.set('provider/a', 'one'), store.set('provider/b', 'two')])
    const fresh = new SecretStore(file, fakeEncryptor())
    expect(await fresh.get('provider/a')).toBe('one')
    expect(await fresh.get('provider/b')).toBe('two')
  })

  test('refuses to store when encryption is unavailable', async () => {
    const store = new SecretStore(file, fakeEncryptor(false))
    await expect(store.set('provider/openai', 'sk-test-123')).rejects.toThrow(/encryption unavailable/i)
  })
})
