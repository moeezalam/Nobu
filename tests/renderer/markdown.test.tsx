import { render } from '@testing-library/react'
import { describe, expect, test } from 'vitest'
import { Markdown } from '@renderer/components/Markdown'
import { installFakeNobu } from './fake-nobu'

function md(text: string) {
  installFakeNobu()
  return render(<Markdown text={text} />).container
}

describe('Markdown', () => {
  test('raw HTML is shown as text, never rendered', () => {
    const c = md('Hello <b>x</b> <img src=x onerror=alert(1)>')
    expect(c.querySelector('b')).toBeNull()
    expect(c.querySelector('img')).toBeNull()
    expect(c.textContent).toContain('<b>x</b>')
  })

  test('javascript: links lose their href', () => {
    const c = md('[a](javascript:alert(1))')
    const hrefs = [...c.querySelectorAll('a')].map((a) => a.getAttribute('href') ?? '')
    expect(hrefs.some((h) => h.toLowerCase().includes('javascript'))).toBe(false)
  })

  test('https links keep their href', () => {
    const c = md('[a](https://x.y)')
    expect(c.querySelector('a')!.getAttribute('href')).toBe('https://x.y')
  })

  test('GFM tables render', () => {
    const c = md('| a | b |\n|---|---|\n| 1 | 2 |')
    expect(c.querySelector('table')).not.toBeNull()
  })

  test('inline math renders with KaTeX', () => {
    const c = md('Area is $x^2$.')
    expect(c.querySelector('.katex')).not.toBeNull()
  })

  test('fenced code becomes a code block with its language label', () => {
    const c = md('```python\nprint(1)\n```')
    expect(c.querySelector('[data-code-block]')).not.toBeNull()
    expect(c.textContent).toContain('python')
    expect(c.textContent).toContain('print(1)')
  })
})
