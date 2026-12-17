import { memo, type ComponentProps } from 'react'
import ReactMarkdown, { type Components } from 'react-markdown'
import rehypeKatex from 'rehype-katex'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import { nobu } from '../lib/api'
import { CodeBlock } from './CodeBlock'

const SAFE_URL = /^(https?:|mailto:)/i

/** Keep only web and mail links; everything else (javascript:, file:, data:…) is dropped. */
export function safeUrl(url: string): string {
  return SAFE_URL.test(url.trim()) ? url : ''
}

// No rehype-raw: react-markdown then shows raw HTML from the model as literal text (pinned by markdown.test.tsx).
const components: Components = {
  a: ({ href, children }) => {
    const url = href ? safeUrl(href) : ''
    if (!url) return <span className="text-ink">{children}</span>
    return (
      <a
        href={url}
        onClick={(e) => {
          e.preventDefault()
          void nobu().app.openExternal(url)
        }}
        className="text-ink underline decoration-ink-3 underline-offset-2 hover:decoration-ink"
      >
        {children}
      </a>
    )
  },
  pre: ({ children }) => <>{children}</>,
  code: ({ className, children }: ComponentProps<'code'>) => {
    const text = String(children ?? '')
    const lang = /language-([\w+#-]+)/.exec(className ?? '')?.[1]
    if (lang || text.includes('\n')) return <CodeBlock code={text.replace(/\n$/, '')} lang={lang ?? ''} />
    return <code className="rounded-md bg-secondary px-1 py-0.5 font-mono text-[0.85em]">{children}</code>
  },
  table: ({ children }) => (
    <div className="my-3 overflow-x-auto">
      <table className="w-full border-collapse text-body">{children}</table>
    </div>
  ),
  th: ({ children }) => <th className="border-b border-line px-3 py-2 text-left font-semibold">{children}</th>,
  td: ({ children }) => <td className="border-b border-line px-3 py-2 align-top">{children}</td>
}

export const Markdown = memo(function Markdown({ text }: { text: string }) {
  return (
    <div className="nobu-prose">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
        urlTransform={safeUrl}
        components={components}
      >
        {text}
      </ReactMarkdown>
    </div>
  )
})
