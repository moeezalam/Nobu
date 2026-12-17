import { appendFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { app, BrowserWindow, net, Notification, protocol, shell } from 'electron'
import { FILE_SCHEME, IPC } from '@shared/api'
import type { StreamEvent } from '@shared/types'
import { ChatEngine } from './chat/engine'
import { isAllowedExternal, resolveDataFile } from './guards'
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

protocol.registerSchemesAsPrivileged([
  { scheme: FILE_SCHEME, privileges: { secure: true, standard: true, supportFetchAPI: true, stream: true } }
])

function resolveDataRoot(): string {
  return process.env['NOBU_DATA_DIR'] || app.getPath('userData')
}

const paths = dataPaths(resolveDataRoot())

function log(msg: string): void {
  const line = `${new Date().toISOString()} ${msg}\n`
  console.error(line.trim())
  void mkdir(paths.logsDir, { recursive: true })
    .then(() => appendFile(join(paths.logsDir, 'main.log'), line))
    .catch(() => {})
}

function isAppUrl(url: string): boolean {
  const devUrl = process.env['ELECTRON_RENDERER_URL']
  return devUrl ? url.startsWith(devUrl) : url.startsWith('file://')
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 760,
    minHeight: 520,
    show: false,
    title: 'Nobu',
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
    if (!isAppUrl(url)) event.preventDefault()
  })

  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (!app.isPackaged && devUrl) void mainWindow.loadURL(devUrl)
  else void mainWindow.loadFile(join(import.meta.dirname, '../renderer/index.html'))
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
    const file = resolveDataFile(paths.root, requested)
    if (!file) return new Response('Forbidden', { status: 403 })
    return net.fetch(pathToFileURL(file).toString())
  })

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
