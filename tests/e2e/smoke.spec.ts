import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron as electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'

// Runs against the built app (`npm run e2e` builds first) with the offline mock model.
let dataDir: string

async function launch(): Promise<{ app: ElectronApplication; win: Page }> {
  const app = await electron.launch({
    args: ['out/main/index.js'],
    env: { ...process.env, NOBU_MOCK_PROVIDER: '1', NOBU_DATA_DIR: dataDir }
  })
  const win = await app.firstWindow()
  await win.waitForLoadState('domcontentloaded')
  return { app, win }
}

test.beforeAll(() => {
  dataDir = mkdtempSync(join(tmpdir(), 'nobu-e2e-'))
})

test.afterAll(() => {
  // Windows may still hold files for a moment after the app exits; a leftover temp folder is harmless.
  try {
    rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  } catch {}
})

test('chat with the mock model, persist, theme, settings, retry', async () => {
  let { app, win } = await launch()

  // 1. Window and empty state
  expect(await win.title()).toBe('Nobu')
  await expect(win.getByRole('heading', { level: 1 })).toContainText(/Good (morning|afternoon|evening)/)

  // 2. Pick the mock model, send, get the streamed reply and an auto title
  await win.getByRole('button', { name: /model/i }).click()
  await win.getByRole('menuitem', { name: /Mock Echo/ }).click()
  await win.getByRole('textbox', { name: 'Message' }).fill('hello')
  await win.keyboard.press('Enter')
  await expect(win.getByText('Echo: hello')).toBeVisible()
  const sidebar = win.getByRole('navigation', { name: 'Sidebar' })
  await expect(sidebar.getByRole('link', { name: 'Mock chat' })).toBeVisible()

  // 3. Survives a restart
  await app.close()
  ;({ app, win } = await launch())
  await win.getByRole('navigation', { name: 'Sidebar' }).getByRole('link', { name: 'Mock chat' }).click()
  await expect(win.getByText('Echo: hello')).toBeVisible()
  await expect(win.getByText('hello', { exact: true })).toBeVisible()

  // 4. Theme switch from the profile menu
  await win.getByRole('button', { name: 'Profile and settings' }).click()
  await win.getByRole('menuitem', { name: 'Theme' }).click()
  await win.getByRole('menuitemradio', { name: 'Dark' }).click()
  await expect.poll(() => win.evaluate(() => document.documentElement.dataset['mode'])).toBe('dark')

  // 6. Retry creates a second version (done before leaving the chat)
  await win.getByText('Echo: hello').hover()
  await win.getByRole('button', { name: 'Retry' }).click()
  await expect(win.getByLabel('Version 2 of 2')).toBeAttached()

  // 5. Every settings page opens
  for (const [path, heading] of [
    ['general', 'General'],
    ['appearance', 'Appearance'],
    ['models', 'Models']
  ] as const) {
    await win.evaluate((p) => (location.hash = `#/settings/${p}`), path)
    await expect(win.getByRole('heading', { level: 1, name: heading })).toBeVisible()
  }

  // 7. The window can't be navigated away from the app (e.g. a file dropped onto it).
  // Checked through the main process: Playwright keeps waiting on a navigation the app cancelled.
  const before = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.webContents.getURL())
  await win.evaluate(() => {
    location.href = 'file:///C:/Windows/win.ini'
  })
  await new Promise((r) => setTimeout(r, 800))
  const after = await app.evaluate(async ({ BrowserWindow }) => {
    const wc = BrowserWindow.getAllWindows()[0]!.webContents
    return { url: wc.getURL(), text: String(await wc.executeJavaScript('document.body.innerText')) }
  })
  expect(after.url).toBe(before)
  expect(after.text).toContain('Models')

  await app.close()
})
