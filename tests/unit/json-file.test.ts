import { mkdtemp, open, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { readJson, writeJsonAtomic } from '../../src/main/store/json-file'

let dir: string

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'nobu-json-'))
})

afterEach(async () => {
  await rm(dir, { recursive: true, force: true })
})

const big = { pad: 'x'.repeat(200_000) }

describe('writeJsonAtomic', () => {
  // On Windows, renaming over a file that is open for reading fails with EPERM.
  test("writes succeed while Nobu's own code keeps reading the same file", async () => {
    const file = join(dir, 'busy.json')
    await writeJsonAtomic(file, { n: 0, ...big })
    let reading = true
    const readers = [0, 1, 2, 3].map(async () => {
      while (reading) await readJson(file)
    })
    const failures: unknown[] = []
    for (let n = 1; n <= 40; n++) {
      await writeJsonAtomic(file, { n, ...big }).catch((e) => failures.push(e))
    }
    reading = false
    await Promise.all(readers)
    expect(failures).toEqual([])
    expect(JSON.parse(await readFile(file, 'utf8')).n).toBe(40)
  }, 30_000)

  test('a write waits out a brief lock held by another program (antivirus, indexer)', async () => {
    const file = join(dir, 'locked.json')
    await writeJsonAtomic(file, { n: 0 })
    const handle = await open(file, 'r')
    setTimeout(() => void handle.close(), 300)
    await writeJsonAtomic(file, { n: 1 })
    expect(JSON.parse(await readFile(file, 'utf8')).n).toBe(1)
  })
})
