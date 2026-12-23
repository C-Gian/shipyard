import { join } from 'node:path'
import { app, BrowserWindow, screen } from 'electron'
import { channels } from '../shared/ipc'
import { windowState } from './ipc'
import { appUrl } from './urls'
import { minWindowSize, openingBounds } from './windowBounds'

export function createMainWindow(devServerUrl: string | undefined): BrowserWindow {
  const bounds = openingBounds(screen.getPrimaryDisplay().workArea)
  const window = new BrowserWindow({
    ...bounds,
    minWidth: minWindowSize.width,
    minHeight: minWindowSize.height,
    frame: false,
    show: false,
    backgroundColor: '#090A0B',
    webPreferences: {
      preload: join(import.meta.dirname, '../preload/index.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      devTools: !app.isPackaged,
      spellcheck: false
    }
  })

  // With Windows scaling, a frameless window is created a few pixels too large.
  window.setBounds(bounds)

  window.once('ready-to-show', () => {
    window.show()
  })

  const sendState = (): void => {
    window.webContents.send(channels.windowStateChanged, windowState(window))
  }
  window.on('maximize', sendState)
  window.on('unmaximize', sendState)
  window.on('enter-full-screen', sendState)
  window.on('leave-full-screen', sendState)

  window.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || input.isAutoRepeat) return
    if (input.key === 'F11') {
      event.preventDefault()
      window.setFullScreen(!window.isFullScreen())
    } else if (input.key === 'F12' && !app.isPackaged) {
      window.webContents.toggleDevTools()
    }
  })

  void window.loadURL(devServerUrl ?? appUrl)
  return window
}
