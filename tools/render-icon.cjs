// Renders build/icon.svg to PNGs with Electron (no extra image tools needed).
// Usage: npx electron tools/render-icon.cjs
const { app, BrowserWindow } = require('electron')
const { readFileSync, writeFileSync } = require('node:fs')
const { join } = require('node:path')

app.commandLine.appendSwitch('force-device-scale-factor', '1')
app.disableHardwareAcceleration()

app.whenReady().then(async () => {
  const root = join(__dirname, '..')
  const svg = readFileSync(join(root, 'build', 'icon.svg'), 'utf8')
  const html = `<!doctype html><html style="background:transparent;overflow:hidden"><body style="margin:0;background:transparent;overflow:hidden">${svg.replace("<svg ", "<svg style=\"display:block\" ")}</body></html>`
  const win = new BrowserWindow({ width: 1024, height: 1024, show: false, frame: false, transparent: true, backgroundColor: "#00000000", webPreferences: { offscreen: true } })
  await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html))
  await new Promise((r) => setTimeout(r, 300))
  const image = await win.webContents.capturePage({ x: 0, y: 0, width: 1024, height: 1024 })
  const out = [
    [join(root, 'build', 'icon.png'), 1024],
    [join(root, 'resources', 'icon.png'), 256]
  ]
  for (const [file, size] of out) {
    const img = size === 1024 ? image : image.resize({ width: size, height: size, quality: 'best' })
    writeFileSync(file, img.toPNG())
    console.log(`wrote ${file} (${img.getSize().width}x${img.getSize().height})`)
  }
  app.quit()
})
