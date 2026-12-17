import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { describe, expect, test } from 'vitest'
import { isAllowedExternal, resolveDataFile } from '../../src/main/guards'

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
