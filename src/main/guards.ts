import { isAbsolute, relative, resolve } from 'node:path'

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
