import { join } from 'node:path'
import { app, Menu, net, protocol, safeStorage, session } from 'electron'
import { serveAppFile } from './appProtocol'
import { DemoWorkspace } from './demo/demoWorkspace'
import { registerIpc } from './ipc'
import { launchOptions } from './launchOptions'
import { createMainWindow } from './mainWindow'
import { MachineVault } from './machines/machineVault'
import { Preferences } from './preferences'
import { protectSession, protectWebContents } from './protections'
import { RealWorkspace } from './realWorkspace'
import { Shipyard } from './shipyard'
import { TokenVault } from './secrets'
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
  const preferences = new Preferences(app.getPath('userData'))
  if (options.demo) preferences.update({ demo: true })
  const folder = app.getPath('userData')
  const vault = new TokenVault(folder, safeStorage)
  const machineVault = new MachineVault(folder, safeStorage)
  await Promise.all([vault.open(), machineVault.open()])
  // Apart from the interface: no cookies, no saved answers.
  const network = session.fromPartition('services', { cache: false })
  const now = (): Date => new Date(Date.now() + options.clockOffsetMs)
  const shipyard = new Shipyard({
    updater: app.isPackaged ? githubUpdater() : simulatedUpdater(options.simulatedUpdate),
    preferences,
    clockOffsetMs: options.clockOffsetMs,
    workspace: (demo, onChange) =>
      demo ? new DemoWorkspace(options.demo ?? 'down', now, onChange) : new RealWorkspace({
            folder,
            preferences,
            vault,
            machineVault,
            onChange,
            fetch: (url, request) => network.fetch(url, request),
            isOnline: () => net.isOnline(),
            now,
            uptimeRobotPaceMs: options.fakeServices ? 0 : 7000,
            addresses: options.fakeServices
              ? {
                  github: `${options.fakeServices}/github`,
                  healthchecks: `${options.fakeServices}/healthchecks`,
                  uptimeRobot: `${options.fakeServices}/uptimerobot`
                }
              : {
                  github: 'https://api.github.com',
                  healthchecks: 'https://healthchecks.io',
                  uptimeRobot: 'https://api.uptimerobot.com/v3'
                }
          })
  })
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
