import { app, type BrowserWindow } from 'electron'
import type { Command } from '../shared/commands'
import { channels, type CommandResult } from '../shared/ipc'
import type { AppState, WindowState } from '../shared/state'
import { UpdateService, type Updater } from './updates/updateService'

const done: CommandResult = { ok: true }

/** Holds the state of the app, runs commands and tells the interface what changed. */
export class Shipyard {
  readonly #updates: UpdateService
  #window: BrowserWindow | null = null
  #sending = false

  constructor(updater: Updater) {
    this.#updates = new UpdateService(updater, () => {
      this.changed()
    })
  }

  attach(window: BrowserWindow): void {
    this.#window = window
    const changed = (): void => {
      this.changed()
    }
    window.on('maximize', changed)
    window.on('unmaximize', changed)
    window.on('enter-full-screen', changed)
    window.on('leave-full-screen', changed)
    window.on('closed', () => {
      this.#window = null
    })
  }

  state(): AppState {
    return {
      version: app.getVersion(),
      window: this.#windowState(),
      updates: this.#updates.state
    }
  }

  #windowState(): WindowState {
    const window = this.#window
    return { maximized: window?.isMaximized() ?? false, fullScreen: window?.isFullScreen() ?? false }
  }

  /** Several changes at once become a single message. */
  changed(): void {
    if (this.#sending) return
    this.#sending = true
    setImmediate(() => {
      this.#sending = false
      this.#window?.webContents.send(channels.stateChanged, this.state())
    })
  }

  async run(command: Command, window: Electron.BrowserWindow): Promise<CommandResult> {
    switch (command.type) {
      case 'window/minimize':
        window.minimize()
        return done
      case 'window/toggle-maximize':
        if (window.isFullScreen()) window.setFullScreen(false)
        else if (window.isMaximized()) window.unmaximize()
        else window.maximize()
        return done
      case 'window/close':
        window.close()
        return done
      case 'updates/check':
        await this.#updates.check()
        return done
      case 'updates/download':
        await this.#updates.download()
        return done
      case 'updates/cancel':
        this.#updates.cancel()
        return done
      case 'updates/restart':
        this.#updates.restart()
        return done
    }
  }
}
