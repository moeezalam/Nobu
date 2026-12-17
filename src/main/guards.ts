import { isAbsolute, relative, resolve } from 'node:path'
import type { ProviderConfig } from '@shared/types'
import { defaultProviders } from './providers/defaults'

const EXTERNAL_PROTOCOLS = new Set(['http:', 'https:', 'mailto:'])

/** Only web and mail links may leave the app for the system browser / mail client. */
export function isAllowedExternal(url: string): boolean {
  try {
    return EXTERNAL_PROTOCOLS.has(new URL(url).protocol)
  } catch {
    return false
  }
}

/** Resolves `requested` against `root`; null when the result would fall outside `root`. */
export function resolveDataFile(root: string, requested: string): string | null {
  const base = resolve(root)
  const target = resolve(base, requested)
  const rel = relative(base, target)
  if (rel === '' || rel.startsWith('..') || isAbsolute(rel)) return null
  return target
}

const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/

/** Ids used in file names (chats, providers): letters, digits, `_` and `-` only. */
export function isSafeId(id: unknown): id is string {
  return typeof id === 'string' && SAFE_ID.test(id)
}

/** Files the `nobu-file://` protocol may serve: attachments and custom fonts only, never settings, secrets or logs. */
export function resolveServedFile(root: string, requested: string): string | null {
  for (const dir of ['attachments', 'fonts']) {
    const file = resolveDataFile(resolve(root, dir), requested)
    if (file) return file
  }
  return null
}

/** Only the app's own page (any `#/route`) may be loaded; blocks e.g. a file dropped onto the window. */
export function isAppNavigation(url: string, appUrl: string): boolean {
  try {
    const target = new URL(url)
    const app = new URL(appUrl)
    target.hash = ''
    app.hash = ''
    return target.href === app.href
  } catch {
    return false
  }
}

/**
 * Validates a provider config coming from the renderer. Built-in cloud providers keep their
 * kind and endpoint, an existing provider never changes kind, and moving a provider to a new
 * URL drops its stored key so a key can only ever reach the host it was entered for.
 */
export function sanitizeProviderSave(
  existing: ProviderConfig[],
  incoming: ProviderConfig
): { config: ProviderConfig; dropKey: boolean } {
  if (!isSafeId(incoming.id) || incoming.id === 'mock') throw new Error('Invalid provider id.')
  const builtIn = defaultProviders().find((p) => p.id === incoming.id)
  const previous = existing.find((p) => p.id === incoming.id)
  const kind = builtIn?.kind ?? previous?.kind ?? incoming.kind
  if (!builtIn && !previous && kind !== 'openai-compatible') {
    throw new Error('New providers must be OpenAI-compatible.')
  }

  let baseURL = incoming.baseURL?.trim() || undefined
  const urlEditable = kind === 'ollama' || kind === 'openai-compatible'
  if (builtIn && (!urlEditable || builtIn.id === 'openrouter')) baseURL = builtIn.baseURL
  if (urlEditable && !(builtIn && builtIn.id === 'openrouter')) {
    if (!baseURL || !/^https?:\/\/[^\s]+$/i.test(baseURL)) throw new Error('Server URL must start with http:// or https://')
  }

  const config: ProviderConfig = {
    id: incoming.id,
    kind,
    name: (builtIn?.name ?? String(incoming.name ?? '').trim()) || incoming.id,
    baseURL,
    enabled: Boolean(incoming.enabled),
    models: Array.isArray(incoming.models) ? incoming.models : []
  }
  const oldURL = previous?.baseURL ?? builtIn?.baseURL
  return { config, dropKey: previous !== undefined && (oldURL ?? '') !== (baseURL ?? '') }
}
