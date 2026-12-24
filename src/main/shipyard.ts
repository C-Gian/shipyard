import { app, clipboard, shell, type BrowserWindow } from 'electron'
import type { Command, CommandError, CostInput } from '../shared/commands'
import { corrected, creditView, ownedCosts, toppedUp, type OwnedCost } from '../shared/credit'
import { channels, type CommandResult } from '../shared/ipc'
import { machineId } from '../shared/machine'
import { guideCommand } from '../shared/machineSetup'
import { newId, schemaVersions, type Cost, type Project } from '../shared/model'
import { localDate } from '../shared/plainDate'
import type { AppState, WindowState } from '../shared/state'
import { DataError, paths } from './data/dataStore'
import { OfflineError, TokenRejectedError } from './data/dataSync'
import { withServer } from './data/migration'
import { NotInDemoError } from './demo/demoWorkspace'
import type { Preferences } from './preferences'
import { MachineError } from './machines/sshLink'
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
    const { projects, unassigned, billing, settings } = workspace.store.read()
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
      machines: workspace.machines.views(),
      unassigned,
      billing,
      settings,
      credit: creditView(billing, this.#costs(), localDate(this.#now())),
      signals: workspace.signals(),
      network: workspace.network(),
      checks: workspace.checks(),
      connections: workspace.connections(),
      sync: workspace.sync()
    }
  }

  /** Also those of old servers still without a project: they are paid all the same. */
  #costs(): OwnedCost[] {
    const { projects, unassigned, waiting } = this.#workspace.store.read()
    return ownedCosts(projects, [...unassigned, ...waiting])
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
        const { id: existing, costs, ...input } = command.project
        const old = existing === null ? undefined : projects.find((project) => project.id === existing)
        if (existing !== null && !old) throw new DataError('not-found')
        const id = existing ?? newId(input.name, this.#usedIds('projects'))
        const project: Project = {
          ...old,
          ...input,
          schemaVersion: schemaVersions.project,
          id,
          costs: withIds(costs, old?.costs ?? [])
        }
        store.write(paths.project(id), project)
        return { ok: true, id }
      }
      case 'project/notes': {
        const project = store.read().projects.find(({ id }) => id === command.id)
        if (!project) throw new DataError('not-found')
        store.write(paths.project(project.id), {
          ...project,
          schemaVersion: schemaVersions.project,
          notes: command.notes
        })
        return
      }
      case 'project/delete':
        store.remove(paths.project(command.id))
        return
      case 'server/assign': {
        const { projects, unassigned } = store.read()
        const project = projects.find(({ id }) => id === command.projectId)
        const server = unassigned.find(({ id }) => id === command.serverId)
        if (!project || !server) throw new DataError('not-found')
        // The file of the server goes away later, once the project is saved.
        store.write(paths.project(project.id), withServer(project, server))
        return
      }

      case 'machine/connect': {
        const { address, port, user, owner } = command
        await workspace.machines.connect(command.machine, { address, port, user, owner })
        return
      }
      case 'machine/owner':
        await workspace.machines.setOwner(command.machine, command.owner)
        return
      case 'machine/guide':
        await workspace.machines.setGuide(command.machine, command.guide)
        return
      case 'machine/reject':
        await workspace.machines.reject(command.machine)
        return
      case 'machine/copy': {
        const id = machineId(command.machine)
        const setup = workspace.machines.views().find((machine) => machine.id === id)?.setup
        const text = setup ? guideCommand(command.which, setup) : null
        if (text === null) throw new DataError('not-found')
        await clipboard.writeText(text)
        return
      }
      case 'machine/ask-key':
        await workspace.machines.askKey(command.machine)
        return
      case 'machine/trust':
        await workspace.machines.trust(command.machine, command.fingerprint)
        return
      case 'machine/read':
        await workspace.machines.read(command.machine)
        return
      case 'machine/forget':
        await workspace.machines.forget(command.machine)
        return
      case 'machine/watch':
        workspace.machines.watch(command.machine)
        return

      case 'billing/top-up':
      case 'billing/correct':
      case 'billing/vat': {
        const billing = { ...store.read().billing, schemaVersion: schemaVersions.billing }
        store.write(
          paths.billing,
          command.type === 'billing/top-up'
            ? toppedUp(billing, this.#costs(), command.cents, today)
            : command.type === 'billing/correct'
              ? corrected(billing, command.cents, today)
              : { ...billing, vat: command.vat }
        )
        return
      }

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
  #usedIds(folder: 'projects'): Set<string> {
    const names = this.#workspace.store.entries().map(([path]) => path)
    return new Set(names.filter((path) => path.startsWith(`${folder}/`)).map((path) => path.slice(folder.length + 1, -5)))
  }
}

/** Gives an id to new costs, and keeps what this version does not know about the others. */
function withIds(costs: readonly CostInput[], old: readonly Cost[]): Cost[] {
  const used = new Set([...old, ...costs].flatMap(({ id }) => id ?? []))
  return costs.map(({ id: existing, ...input }) => {
    const id = existing ?? newId(input.name, used)
    used.add(id)
    return { ...old.find((cost) => cost.id === id), ...input, id }
  })
}

function errorCode(error: unknown): CommandError {
  if (error instanceof DataError) return error.code
  if (error instanceof NotInDemoError) return 'not-in-demo'
  if (error instanceof OfflineError) return 'offline'
  if (error instanceof TokenRejectedError) return 'token-rejected'
  if (error instanceof NoEncryptionError) return 'no-encryption'
  if (error instanceof MachineError) return 'machine-unreachable'
  return 'unexpected'
}
