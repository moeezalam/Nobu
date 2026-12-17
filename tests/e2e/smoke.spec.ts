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
  rmSync(dataDir, { recursive: true, force: true })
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

  await app.close()
})
