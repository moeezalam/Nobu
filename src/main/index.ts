import { appendFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { app, BrowserWindow, net, Notification, protocol, session, shell } from 'electron'
import { FILE_SCHEME, IPC } from '@shared/api'
import type { StreamEvent } from '@shared/types'
import { ChatEngine } from './chat/engine'
import { isAllowedExternal, isAppNavigation, resolveServedFile } from './guards'
import { registerIpc } from './ipc'
import { dataPaths } from './paths'
import { ProviderRegistry } from './providers/registry'
import { SecretStore } from './secrets'
import { electronEncryptor } from './secrets-electron'
import { ChatStore } from './store/chat-store'
import { SettingsStore } from './store/settings-store'

const isMac = process.platform === 'darwin'
let mainWindow: BrowserWindow | null = null

app.setName('Nobu')

/**
 * The single-instance lock is tied to the userData folder, so pointing userData at the
 * data folder gives each data folder its own instance: tests (NOBU_DATA_DIR) and the dev
 * build ("Nobu-dev") never hand off to, or share chats with, the installed app.
 */
function resolveDataRoot(): string {
  const override = process.env['NOBU_DATA_DIR']
  if (override) return override
  return app.isPackaged ? app.getPath('userData') : join(app.getPath('appData'), 'Nobu-dev')
}
app.setPath('userData', resolveDataRoot())

protocol.registerSchemesAsPrivileged([
  { scheme: FILE_SCHEME, privileges: { secure: true, standard: true, supportFetchAPI: true, stream: true } }
])

const paths = dataPaths(app.getPath('userData'))

function log(msg: string): void {
  const line = `${new Date().toISOString()} ${msg}\n`
  console.error(line.trim())
  void mkdir(paths.logsDir, { recursive: true })
    .then(() => appendFile(join(paths.logsDir, 'main.log'), line))
    .catch(() => {})
}

const INDEX_HTML = join(import.meta.dirname, '../renderer/index.html')

function appUrl(): string {
  const devUrl = process.env['ELECTRON_RENDERER_URL']
  return !app.isPackaged && devUrl ? devUrl : pathToFileURL(INDEX_HTML).href
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 760,
    minHeight: 520,
    show: false,
    title: 'Nobu',
    icon: isMac ? undefined : join(app.getAppPath(), 'resources', 'icon.png'),
    titleBarStyle: 'hidden',
    ...(isMac
      ? { trafficLightPosition: { x: 14, y: 14 } }
      : { titleBarOverlay: { color: '#00000000', symbolColor: '#0b0b0b', height: 40 } }),
    webPreferences: {
      preload: join(import.meta.dirname, '../preload/index.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false
    }
  })

  mainWindow.on('ready-to-show', () => mainWindow?.show())
  mainWindow.on('closed', () => {
    mainWindow = null
  })

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedExternal(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!isAppNavigation(url, appUrl())) event.preventDefault()
  })
  mainWindow.webContents.on('will-attach-webview', (event) => event.preventDefault())

  void mainWindow.loadURL(appUrl())
}

async function start(): Promise<void> {
  const chats = new ChatStore(paths, log)
  const settings = new SettingsStore(paths)
  const secrets = new SecretStore(paths.secrets, electronEncryptor())
  const registry = new ProviderRegistry({ settings, secrets, mock: process.env['NOBU_MOCK_PROVIDER'] === '1' })

  const emit = (e: StreamEvent): void => {
    mainWindow?.webContents.send(IPC.chatEvent, e)
    if (e.type === 'done') void notifyDone(e.chatId)
  }
  const notifyDone = async (chatId: string): Promise<void> => {
    if (!Notification.isSupported() || !mainWindow || mainWindow.isFocused()) return
    if (!(await settings.get()).notifications) return
    const chat = await chats.get(chatId)
    new Notification({ title: 'Nobu replied', body: chat?.title ?? '' }).show()
  }
  const engine = new ChatEngine({ chats, settings, registry, emit, log })

  const recovered = await chats.recoverInterrupted()
  if (recovered) log(`Marked ${recovered} interrupted repl${recovered === 1 ? 'y' : 'ies'} as stopped.`)

  protocol.handle(FILE_SCHEME, async (request) => {
    const requested = decodeURIComponent(new URL(request.url).pathname.replace(/^\//, ''))
    const file = resolveServedFile(paths.root, requested)
    if (!file) return new Response('Forbidden', { status: 403 })
    return net.fetch(pathToFileURL(file).toString())
  })

  // Nobu needs no camera, microphone, location or other web permissions; only clipboard writes (Copy buttons).
  const allowed = (permission: string) => permission === 'clipboard-sanitized-write'
  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => callback(allowed(permission)))
  session.defaultSession.setPermissionCheckHandler((_wc, permission) => allowed(permission))

  registerIpc({ chats, settings, registry, engine, secrets, paths, win: () => mainWindow })
  createWindow()
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.focus()
    }
  })
  void app.whenReady().then(async () => {
    try {
      await start()
    } catch (err) {
      log(`Startup failed: ${err instanceof Error ? (err.stack ?? err.message) : String(err)}`)
      app.quit()
    }
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })
  app.on('window-all-closed', () => {
    if (!isMac) app.quit()
  })
}
