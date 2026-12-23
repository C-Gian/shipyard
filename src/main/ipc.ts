import { app, BrowserWindow, ipcMain, type IpcMainInvokeEvent } from 'electron'
import { z } from 'zod'
import { channels, windowActions, type AppInfo, type WindowState } from '../shared/ipc'
import { guardedHandler } from './guardedHandler'

const noArguments = z.tuple([])

function windowOf(event: IpcMainInvokeEvent): Electron.BrowserWindow {
  const window = BrowserWindow.fromWebContents(event.sender)
  if (!window) throw new Error('Window not found')
  return window
}

export function windowState(window: Electron.BrowserWindow): WindowState {
  return { maximized: window.isMaximized(), fullScreen: window.isFullScreen() }
}

export function registerIpc(isOwnUrl: (url: string) => boolean): void {
  function handle<Args extends z.ZodTuple>(
    channel: string,
    schema: Args,
    handler: (event: IpcMainInvokeEvent, ...args: z.output<Args>) => unknown
  ): void {
    ipcMain.handle(channel, guardedHandler(isOwnUrl, schema, handler))
  }

  handle(channels.appInfo, noArguments, (): AppInfo => ({ version: app.getVersion() }))

  handle(channels.windowGetState, noArguments, (event) => windowState(windowOf(event)))

  handle(channels.windowAction, z.tuple([z.enum(windowActions)]), (event, action) => {
    const window = windowOf(event)
    switch (action) {
      case 'minimize':
        window.minimize()
        break
      case 'toggle-maximize':
        if (window.isFullScreen()) window.setFullScreen(false)
        else if (window.isMaximized()) window.unmaximize()
        else window.maximize()
        break
      case 'close':
        window.close()
        break
    }
  })
}
