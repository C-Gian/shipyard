import { BrowserWindow, ipcMain, type IpcMainInvokeEvent } from 'electron'
import { z } from 'zod'
import { commandSchema, type Command } from '../shared/commands'
import { channels, type CommandResult } from '../shared/ipc'
import type { AppState } from '../shared/state'
import { guardedHandler } from './guardedHandler'

export interface IpcTarget {
  state(): AppState
  run(command: Command, window: Electron.BrowserWindow): Promise<CommandResult>
}

export function registerIpc(isOwnUrl: (url: string) => boolean, target: IpcTarget): void {
  const getState = guardedHandler(isOwnUrl, z.tuple([]), () => target.state())
  const run = guardedHandler(
    isOwnUrl,
    z.tuple([commandSchema]),
    (event: IpcMainInvokeEvent, command) => {
      const window = BrowserWindow.fromWebContents(event.sender)
      if (!window) throw new Error('Window not found')
      return target.run(command, window)
    }
  )
  ipcMain.handle(channels.getState, getState)
  ipcMain.handle(channels.command, run)
}
