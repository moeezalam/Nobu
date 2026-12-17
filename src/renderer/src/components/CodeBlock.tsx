import { Check, Copy } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { HighlighterGeneric } from 'shiki'

type Highlighter = HighlighterGeneric<string, string>
let highlighter: Promise<Highlighter> | null = null

/** One lazily-created highlighter; the JavaScript regex engine avoids WebAssembly (blocked by our CSP). */
function getHighlighter(): Promise<Highlighter> {
  highlighter ??= Promise.all([import('shiki'), import('shiki/engine/javascript')]).then(
    ([shiki, js]) =>
      shiki.createHighlighter({
        themes: ['github-light', 'github-dark'],
        langs: [],
        engine: js.createJavaScriptRegexEngine()
      }) as Promise<Highlighter>
  )
  return highlighter
}

async function highlight(code: string, lang: string): Promise<string | null> {
  const [h, { bundledLanguages }] = await Promise.all([getHighlighter(), import('shiki')])
  if (!(lang in bundledLanguages)) return null
  if (!h.getLoadedLanguages().includes(lang)) await h.loadLanguage(lang as never)
  return h.codeToHtml(code, { lang, themes: { light: 'github-light', dark: 'github-dark' }, defaultColor: false })
}

export function CodeBlock({ code, lang }: { code: string; lang: string }) {
  const [html, setHtml] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    let alive = true
    highlight(code, lang)
      .then((h) => alive && setHtml(h))
      .catch(() => alive && setHtml(null))
    return () => {
      alive = false
    }
  }, [code, lang])

  const copy = () => {
    void navigator.clipboard?.writeText(code).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    })
  }

  return (
    <div data-code-block className="not-prose my-3 overflow-hidden rounded-xl border border-line bg-card">
      <div className="flex h-8 items-center justify-between border-b border-line px-3 font-sans text-caption text-ink-3">
        <span>{lang || 'text'}</span>
        <button type="button" onClick={copy} aria-label="Copy code" className="inline-flex items-center gap-1 rounded px-1 hover:text-ink">
          {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      {html ? (
        // Shiki escapes the code; this HTML is its own output, not model text.
        <div className="nobu-shiki overflow-x-auto p-3 font-mono text-footnote leading-relaxed" dangerouslySetInnerHTML={{ __html: html }} />
      ) : (
        <pre className="overflow-x-auto p-3 font-mono text-footnote leading-relaxed text-ink">
          <code>{code}</code>
        </pre>
      )}
    </div>
  )
}
