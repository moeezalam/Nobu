import { readJson, writeJsonAtomic, WriteQueue } from './store/json-file'

export interface Encryptor {
  isAvailable(): boolean
  encrypt(s: string): Buffer
  decrypt(b: Buffer): string
}

type SecretFile = Record<string, string>

/** Values are encrypted (OS keychain-backed via Electron safeStorage) before touching disk. */
export class SecretStore {
  private readonly queue = new WriteQueue()

  constructor(
    private readonly file: string,
    private readonly enc: Encryptor
  ) {}

  private async read(): Promise<SecretFile> {
    return (await readJson<SecretFile>(this.file)) ?? {}
  }

  async get(key: string): Promise<string | null> {
    const stored = (await this.read())[key]
    if (stored === undefined) return null
    return this.enc.decrypt(Buffer.from(stored, 'base64'))
  }

  async has(key: string): Promise<boolean> {
    return key in (await this.read())
  }

  /** Writes are queued so two concurrent sets both land. */
  set(key: string, value: string | null): Promise<void> {
    return this.queue.run(async () => {
      const data = await this.read()
      if (value === null) {
        delete data[key]
      } else {
        if (!this.enc.isAvailable()) {
          throw new Error('Secure storage encryption unavailable on this system; the key was not saved.')
        }
        data[key] = this.enc.encrypt(value).toString('base64')
      }
      await writeJsonAtomic(this.file, data)
    })
  }
}
