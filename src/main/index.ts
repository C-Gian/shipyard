import { join } from 'node:path'
import { app, Menu, protocol } from 'electron'
import { serveAppFile } from './appProtocol'
import { registerIpc } from './ipc'
import { launchOptions } from './launchOptions'
import { createMainWindow } from './mainWindow'
import { protectSession, protectWebContents } from './protections'
import { Shipyard } from './shipyard'
import { githubUpdater } from './updates/githubUpdater'
import { simulatedUpdater } from './updates/simulatedUpdater'
import { appScheme, appUrl, isOwnUrl } from './urls'

// Set by electron-vite during development. An installed app always ignores it.
const devServerUrl = app.isPackaged ? undefined : process.env['ELECTRON_RENDERER_URL']
const isOwn = (url: string): boolean => isOwnUrl(url, devServerUrl)

// Development never touches the data of the installed app.
if (!app.isPackaged && !app.commandLine.hasSwitch('user-data-dir')) {
  app.setPath('userData', join(app.getPath('appData'), 'Shipyard Development'))
}

protocol.registerSchemesAsPrivileged([
  { scheme: appScheme, privileges: { standard: true, secure: true } }
])

async function start(): Promise<void> {
  protectWebContents(isOwn)
  await app.whenReady()

  Menu.setApplicationMenu(null)
  protectSession(devServerUrl)
  const interfaceFolder = join(import.meta.dirname, '../renderer')
  protocol.handle(appScheme, (request) => serveAppFile(interfaceFolder, request))

  const options = launchOptions()
  const shipyard = new Shipyard(
    app.isPackaged ? githubUpdater() : simulatedUpdater(options.simulatedUpdate)
  )
  registerIpc(isOwn, shipyard)

  const window = createMainWindow()
  shipyard.attach(window)
  void window.loadURL(devServerUrl ?? appUrl)

  app.on('second-instance', () => {
    if (window.isDestroyed()) return
    if (window.isMinimized()) window.restore()
    window.focus()
  })
}

app.on('window-all-closed', () => {
  app.quit()
})

// Opening Shipyard twice brings the first window forward.
if (app.requestSingleInstanceLock()) void start()
else app.quit()
