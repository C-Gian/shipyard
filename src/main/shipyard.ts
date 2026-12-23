import { app, shell, type BrowserWindow } from 'electron'
import type { Command, CommandError } from '../shared/commands'
import { corrected, creditView, toppedUp } from '../shared/credit'
import { channels, type CommandResult } from '../shared/ipc'
import { newId, schemaVersion, type Project, type Server } from '../shared/model'
import { localDate } from '../shared/plainDate'
import type { AppState, WindowState } from '../shared/state'
import { DataError, paths } from './data/dataStore'
import { OfflineError, TokenRejectedError } from './data/dataSync'
import { NotInDemoError } from './demo/demoWorkspace'
import type { Preferences } from './preferences'
import { NoEncryptionError } from './secrets'
import { UpdateService, type Updater } from './updates/updateService'
import { externalUrl } from './urls'
import type { Workspace } from './workspace'

export interface ShipyardParts {
  updater: Updater
  preferences: Preferences
  clockOffsetMs: number
  /** Builds the place where projects come from. */
  workspace(demo: boolean, onChange: () => void): Workspace
}

const done: CommandResult = { ok: true }

/** Holds the state of the app, runs commands and tells the interface what changed. */
export class Shipyard {
  readonly #parts: ShipyardParts
  readonly #updates: UpdateService
  #workspace: Workspace
  #window: BrowserWindow | null = null
  #sending = false

  constructor(parts: ShipyardParts) {
    this.#parts = parts
    this.#updates = new UpdateService(parts.updater, this.changed)
    this.#workspace = this.#openWorkspace()
  }

  #now(): Date {
    return new Date(Date.now() + this.#parts.clockOffsetMs)
  }

  #openWorkspace(): Workspace {
    const workspace = this.#parts.workspace(this.#parts.preferences.value.demo, this.changed)
    workspace.start()
    return workspace
  }

  attach(window: BrowserWindow): void {
    this.#window = window
    window.on('maximize', this.changed)
    window.on('unmaximize', this.changed)
    window.on('enter-full-screen', this.changed)
    window.on('leave-full-screen', this.changed)
    window.on('closed', () => {
      this.#window = null
      this.#workspace.stop()
    })
  }

  state(): AppState {
    const workspace = this.#workspace
    const { projects, servers, billing, settings } = workspace.store.read()
    const { demo, setupDone, language, lastProjectId } = this.#parts.preferences.value
    return {
      version: app.getVersion(),
      window: this.#windowState(),
      updates: this.#updates.state,
      mode: demo ? 'demo' : setupDone ? 'real' : 'setup',
      preferences: {
        language,
        lastProjectId,
        startWithWindows: app.isPackaged && app.getLoginItemSettings().openAtLogin
      },
      clockOffsetMs: this.#parts.clockOffsetMs,
      projects: projects.map((project) => ({
        ...project,
        health: workspace.health(project),
        history: workspace.history(project),
        release: workspace.release(project)
      })),
      servers,
      billing,
      settings,
      credit: creditView(billing, servers, localDate(this.#now())),
      repositories: workspace.repositories(),
      newRepositories: workspace.newRepositories(),
      signals: workspace.signals(),
      network: workspace.network(),
      checks: workspace.checks(),
      connections: workspace.connections(),
      sync: workspace.sync()
    }
  }

  #windowState(): WindowState {
    const window = this.#window
    return { maximized: window?.isMaximized() ?? false, fullScreen: window?.isFullScreen() ?? false }
  }

  /** Several changes at once become a single message. */
  readonly changed = (): void => {
    if (this.#sending) return
    this.#sending = true
    setImmediate(() => {
      this.#sending = false
      this.#window?.webContents.send(channels.stateChanged, this.state())
    })
  }

  async run(command: Command, window: Electron.BrowserWindow): Promise<CommandResult> {
    try {
      return (await this.#run(command, window)) ?? done
    } catch (error) {
      return { ok: false, error: errorCode(error) }
    } finally {
      this.changed()
    }
  }

  async #run(command: Command, window: Electron.BrowserWindow): Promise<CommandResult | undefined> {
    const { preferences } = this.#parts
    const workspace = this.#workspace
    const { store } = workspace
    const today = localDate(this.#now())

    switch (command.type) {
      case 'window/minimize':
        window.minimize()
        return
      case 'window/toggle-maximize':
        if (window.isFullScreen()) window.setFullScreen(false)
        else if (window.isMaximized()) window.unmaximize()
        else window.maximize()
        return
      case 'window/close':
        window.close()
        return
      case 'link/open': {
        const url = externalUrl(command.url)
        if (url !== null) await shell.openExternal(url)
        return
      }

      case 'updates/check':
        await this.#updates.check()
        return
      case 'updates/download':
        await this.#updates.download()
        return
      case 'updates/cancel':
        this.#updates.cancel()
        return
      case 'updates/restart':
        this.#updates.restart()
        return

      case 'preferences/language':
        preferences.update({ language: command.language })
        return
      case 'preferences/last-project':
        // The demo has its own projects: they are not worth remembering.
        if (!preferences.value.demo) preferences.update({ lastProjectId: command.id })
        return
      case 'preferences/start-with-windows':
        // In development this would register Electron itself.
        if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: command.enabled })
        return
      case 'preferences/demo':
        if (preferences.value.demo === command.enabled) return
        preferences.update({ demo: command.enabled })
        workspace.stop()
        this.#workspace = this.#openWorkspace()
        return
      case 'setup/finish':
        preferences.update({ setupDone: true })
        return

      case 'project/save': {
        const { projects } = store.read()
        const { id: existing, ...input } = command.project
        const old = existing === null ? undefined : projects.find((project) => project.id === existing)
        if (existing !== null && !old) throw new DataError('not-found')
        const id = existing ?? newId(input.name, this.#usedIds('projects'))
        const project: Project = { ...old, ...input, schemaVersion, id }
        store.write(paths.project(id), project)
        return { ok: true, id }
      }
      case 'project/notes': {
        const project = store.read().projects.find(({ id }) => id === command.id)
        if (!project) throw new DataError('not-found')
        store.write(paths.project(project.id), { ...project, notes: command.notes })
        return
      }
      case 'project/delete':
        store.remove(paths.project(command.id))
        return
      case 'repository/ignore':
      case 'repository/restore': {
        const { settings } = store.read()
        const others = settings.ignoredRepositories.filter((name) => name !== command.fullName)
        store.write(paths.settings, {
          ...settings,
          ignoredRepositories:
            command.type === 'repository/ignore' ? [...others, command.fullName].sort() : others
        })
        return
      }

      case 'server/save': {
        const { servers } = store.read()
        const { id: existing, ...input } = command.server
        const old = existing === null ? undefined : servers.find((server) => server.id === existing)
        if (existing !== null && !old) throw new DataError('not-found')
        const id = existing ?? newId(input.name, this.#usedIds('servers'))
        const server: Server = { ...old, ...input, schemaVersion, id }
        store.write(paths.server(id), server)
        return { ok: true, id }
      }
      case 'server/delete':
        if (store.read().projects.some((project) => project.serverId === command.id))
          return { ok: false, error: 'server-in-use' }
        store.remove(paths.server(command.id))
        return

      case 'billing/top-up': {
        const { billing, servers } = store.read()
        store.write(paths.billing, toppedUp(billing, servers, command.cents, today))
        return
      }
      case 'billing/correct':
        store.write(paths.billing, corrected(store.read().billing, command.cents, today))
        return
      case 'billing/vat':
        store.write(paths.billing, { ...store.read().billing, vat: command.vat })
        return

      case 'checks/run':
        await workspace.runChecks()
        return
      case 'checks/slow-threshold':
        store.write(paths.settings, { ...store.read().settings, slowThresholdMs: command.ms })
        return

      case 'token/save':
        await workspace.saveToken(command.kind, command.token)
        return
      case 'token/remove':
        await workspace.removeToken(command.kind)
        return
      case 'data/repository':
        await workspace.chooseDataRepository(command.fullName)
        return
      case 'data/sync':
        await workspace.synchronize()
        return
      case 'data/resolve':
        store.resolve(command.path, command.keep)
        await workspace.synchronize()
        return
    }
  }

  /** Also counts broken and deleted files, so that a new one never lands on them. */
  #usedIds(folder: 'projects' | 'servers'): Set<string> {
    const names = this.#workspace.store.entries().map(([path]) => path)
    return new Set(names.filter((path) => path.startsWith(`${folder}/`)).map((path) => path.slice(folder.length + 1, -5)))
  }
}

function errorCode(error: unknown): CommandError {
  if (error instanceof DataError) return error.code
  if (error instanceof NotInDemoError) return 'not-in-demo'
  if (error instanceof OfflineError) return 'offline'
  if (error instanceof TokenRejectedError) return 'token-rejected'
  if (error instanceof NoEncryptionError) return 'no-encryption'
  return 'unexpected'
}
