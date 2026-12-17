import { randomBytes } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'

export class CorruptFileError extends Error {
  constructor(
    readonly path: string,
    cause: unknown
  ) {
    super(`Could not parse ${path}: ${cause instanceof Error ? cause.message : String(cause)}`)
    this.name = 'CorruptFileError'
  }
}

/**
 * Nobu's own reads and writes of one file run one at a time: an open read handle would
 * make the write's rename fail on Windows. Other programs' brief locks are handled by
 * `renameWithRetry`.
 */
const fileQueues = new Map<string, Promise<unknown>>()

function onFile<T>(file: string, task: () => Promise<T>): Promise<T> {
  const key = resolve(file).toLowerCase()
  const next = (fileQueues.get(key) ?? Promise.resolve()).catch(() => {}).then(task)
  fileQueues.set(key, next)
  const cleanup = () => {
    if (fileQueues.get(key) === next) fileQueues.delete(key)
  }
  next.then(cleanup, cleanup)
  return next
}

/** Missing file → null. Unparsable file → CorruptFileError. */
export async function readJson<T>(file: string): Promise<T | null> {
  let text: string
  try {
    text = await onFile(file, () => readFile(file, 'utf8'))
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw err
  }
  try {
    return JSON.parse(text) as T
  } catch (err) {
    throw new CorruptFileError(file, err)
  }
}

const RETRYABLE = new Set(['EPERM', 'EACCES', 'EBUSY'])

/**
 * On Windows, renaming over a file fails with EPERM/EACCES/EBUSY while any other handle
 * (our own reader, antivirus, search indexer) has it open. Those locks are brief, so retry
 * with backoff (~3 s total) before giving up.
 */
async function renameWithRetry(from: string, to: string): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    try {
      await rename(from, to)
      return
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code ?? ''
      if (!RETRYABLE.has(code) || attempt >= 15) throw err
      await new Promise((r) => setTimeout(r, Math.min(10 * 2 ** attempt, 250)))
    }
  }
}

/** Writes to a temp file then renames, so readers never see a half-written file. */
export async function writeJsonAtomic(file: string, data: unknown): Promise<void> {
  await mkdir(dirname(file), { recursive: true })
  const tmp = `${file}.tmp-${randomBytes(6).toString('hex')}`
  try {
    await writeFile(tmp, JSON.stringify(data, null, 2), 'utf8')
    await onFile(file, () => renameWithRetry(tmp, file))
  } catch (err) {
    await rm(tmp, { force: true })
    throw err
  }
}

/** Runs async tasks one after another; a failed task doesn't block later ones. */
export class WriteQueue {
  private tail: Promise<unknown> = Promise.resolve()

  run<T>(task: () => Promise<T>): Promise<T> {
    const next = this.tail.catch(() => {}).then(task)
    this.tail = next
    return next
  }
}
