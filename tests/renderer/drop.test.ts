import { afterEach, describe, expect, test } from 'vitest'
import { preventFileDrops } from '@renderer/lib/drop'

let stop: () => void = () => {}
afterEach(() => stop())

describe('preventFileDrops', () => {
  test('dragging or dropping a file onto the window does not navigate the app', () => {
    stop = preventFileDrops(window)
    for (const type of ['dragover', 'drop']) {
      const e = new Event(type, { bubbles: true, cancelable: true })
      window.dispatchEvent(e)
      expect(e.defaultPrevented).toBe(true)
    }
  })
})
