import { randomBytes } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

export class CorruptFileError extends Error {
  constructor(
    readonly path: string,
    cause: unknown
  ) {
    super(`Could not parse ${path}: ${cause instanceof Error ? cause.message : String(cause)}`)
    this.name = 'CorruptFileError'
  }
}

/** Missing file → null. Unparsable file → CorruptFileError. */
export async function readJson<T>(file: string): Promise<T | null> {
  let text: string
  try {
    text = await readFile(file, 'utf8')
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

/** Writes to a temp file then renames, so readers never see a half-written file. */
export async function writeJsonAtomic(file: string, data: unknown): Promise<void> {
  await mkdir(dirname(file), { recursive: true })
  const tmp = `${file}.tmp-${randomBytes(6).toString('hex')}`
  try {
    await writeFile(tmp, JSON.stringify(data, null, 2), 'utf8')
    await rename(tmp, file)
  } catch (err) {
    await rm(tmp, { force: true })
    throw err
  }
}
