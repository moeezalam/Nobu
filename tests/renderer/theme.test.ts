import { afterEach, describe, expect, test } from 'vitest'
import { applyFonts, applyScale, applyTheme } from '@renderer/lib/theme'

function fakeMql(dark: boolean) {
  const listeners = new Set<(e: { matches: boolean }) => void>()
  return {
    matches: dark,
    addEventListener: (_: string, cb: (e: { matches: boolean }) => void) => listeners.add(cb),
    removeEventListener: (_: string, cb: (e: { matches: boolean }) => void) => listeners.delete(cb),
    fire(next: boolean) {
      this.matches = next
      listeners.forEach((cb) => cb({ matches: next }))
    }
  }
}

const root = () => document.documentElement
const fileUrl = (p: string) => `nobu-file://local/${encodeURIComponent(p)}`

afterEach(() => {
  root().removeAttribute('data-mode')
  root().removeAttribute('style')
  document.getElementById('nobu-custom-fonts')?.remove()
})

describe('applyTheme', () => {
  test('dark sets data-mode', () => {
    applyTheme('dark', fakeMql(false) as unknown as MediaQueryList)
    expect(root().dataset['mode']).toBe('dark')
  })

  test('system follows the OS and its changes until unsubscribed', () => {
    const mql = fakeMql(true)
    const stop = applyTheme('system', mql as unknown as MediaQueryList)
    expect(root().dataset['mode']).toBe('dark')
    mql.fire(false)
    expect(root().dataset['mode']).toBe('light')
    stop()
    mql.fire(true)
    expect(root().dataset['mode']).toBe('light')
  })
})

describe('applyFonts', () => {
  test('dyslexic font replaces sans and serif', () => {
    applyFonts('dyslexic', {}, fileUrl)
    expect(root().style.getPropertyValue('--nobu-font-sans')).toContain('OpenDyslexic')
    expect(root().style.getPropertyValue('--nobu-font-serif')).toContain('OpenDyslexic')
  })

  test('default uses the bundled lookalikes', () => {
    applyFonts('default', {}, fileUrl)
    expect(root().style.getPropertyValue('--nobu-font-sans')).toContain('Inter Variable')
    expect(root().style.getPropertyValue('--nobu-font-serif')).toContain('Source Serif 4 Variable')
    expect(root().style.getPropertyValue('--nobu-font-mono')).toContain('JetBrains Mono Variable')
  })

  test('a custom serif file is loaded and used', () => {
    applyFonts('default', { serif: 'C:/data/fonts/serif-abc.woff2' }, fileUrl)
    const css = document.getElementById('nobu-custom-fonts')!.textContent!
    expect(css).toContain('NobuCustomSerif')
    expect(css).toContain('nobu-file://')
    expect(root().style.getPropertyValue('--nobu-font-serif')).toContain('NobuCustomSerif')
  })

  test('an empty custom slot means no custom font', () => {
    applyFonts('default', { serif: '' }, fileUrl)
    expect(root().style.getPropertyValue('--nobu-font-serif')).not.toContain('NobuCustomSerif')
  })
})

describe('applyScale', () => {
  test('125% sets a 20px root font size', () => {
    applyScale(1.25)
    expect(root().style.fontSize).toBe('20px')
  })
})
