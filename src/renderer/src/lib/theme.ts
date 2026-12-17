import type { ChatFont, Settings, ThemeMode, UiScale } from '@shared/types'

const SANS_FALLBACK = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'
const SERIF_FALLBACK = 'Georgia, Cambria, "Times New Roman", Times, serif'
const MONO_FALLBACK = 'ui-monospace, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace'

const STACKS: Record<ChatFont, { sans: string; serif: string }> = {
  default: { sans: `"Inter Variable", ${SANS_FALLBACK}`, serif: `"Source Serif 4 Variable", ${SERIF_FALLBACK}` },
  system: { sans: SANS_FALLBACK, serif: `"Source Serif 4 Variable", ${SERIF_FALLBACK}` },
  dyslexic: { sans: `"OpenDyslexic", ${SANS_FALLBACK}`, serif: `"OpenDyslexic", ${SANS_FALLBACK}` },
  atkinson: { sans: `"Atkinson Hyperlegible Next", ${SANS_FALLBACK}`, serif: `"Atkinson Hyperlegible Next", ${SANS_FALLBACK}` }
}
const MONO_STACK = `"JetBrains Mono Variable", ${MONO_FALLBACK}`

function setMode(mode: 'light' | 'dark'): void {
  document.documentElement.dataset['mode'] = mode
  void window.nobu?.app.setTitleBarTheme(mode).catch(() => {})
}

/** Applies light/dark; for `system` follows the OS until the returned function is called. */
export function applyTheme(mode: ThemeMode, mql: MediaQueryList = window.matchMedia('(prefers-color-scheme: dark)')): () => void {
  if (mode !== 'system') {
    setMode(mode)
    return () => {}
  }
  setMode(mql.matches ? 'dark' : 'light')
  const onChange = (e: { matches: boolean }) => setMode(e.matches ? 'dark' : 'light')
  mql.addEventListener('change', onChange as (e: MediaQueryListEvent) => void)
  return () => mql.removeEventListener('change', onChange as (e: MediaQueryListEvent) => void)
}

export function applyScale(scale: UiScale): void {
  const root = document.documentElement
  root.style.fontSize = `${16 * scale}px`
  root.style.setProperty('--nobu-rem-scale', String(scale))
}

const CUSTOM_FAMILY = { sans: 'NobuCustomSans', serif: 'NobuCustomSerif', mono: 'NobuCustomMono' } as const

export function applyFonts(
  chatFont: ChatFont,
  custom: Settings['appearance']['customFonts'],
  fileUrl: (p: string) => string
): void {
  const base = STACKS[chatFont] ?? STACKS.default
  const stacks = { sans: base.sans, serif: base.serif, mono: MONO_STACK }
  const faces: string[] = []
  for (const slot of ['sans', 'serif', 'mono'] as const) {
    const file = custom[slot]
    if (!file) continue
    faces.push(`@font-face { font-family: '${CUSTOM_FAMILY[slot]}'; src: url("${fileUrl(file)}"); font-display: swap; }`)
    stacks[slot] = `'${CUSTOM_FAMILY[slot]}', ${stacks[slot]}`
  }

  let style = document.getElementById('nobu-custom-fonts')
  if (!style) {
    style = document.createElement('style')
    style.id = 'nobu-custom-fonts'
    document.head.appendChild(style)
  }
  style.textContent = faces.join('\n')

  const root = document.documentElement.style
  root.setProperty('--nobu-font-sans', stacks.sans)
  root.setProperty('--nobu-font-serif', stacks.serif)
  root.setProperty('--nobu-font-mono', stacks.mono)
}
