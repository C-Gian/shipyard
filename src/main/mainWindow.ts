import { join } from 'node:path'
import { app, BrowserWindow, screen } from 'electron'
import { minWindowSize, restoredBounds } from './windowBounds'

export function createMainWindow(): BrowserWindow {
  const bounds = restoredBounds(screen.getPrimaryDisplay().workArea)
  const window = new BrowserWindow({
    ...bounds,
    minWidth: minWindowSize.width,
    minHeight: minWindowSize.height,
    frame: false,
    show: false,
    backgroundColor: '#08090A',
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
    // Maximised, not full screen: the Windows taskbar stays visible.
    window.maximize()
    window.show()
  })

  window.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || input.isAutoRepeat) return
    if (input.key === 'F11') {
      event.preventDefault()
      window.setFullScreen(!window.isFullScreen())
    } else if (input.key === 'F12' && !app.isPackaged) {
      window.webContents.toggleDevTools()
    }
  })

  return window
}
