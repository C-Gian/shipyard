import type { Project } from '../shared/model'
import type {
  ConnectionsView,
  HealthView,
  HistoryView,
  ReleaseView,
  SignalView,
  SyncView,
  TokenKind
} from '../shared/state'
import { Connections } from './connections'
import type { DataStore } from './data/dataStore'
import { DataSync } from './data/dataSync'
import { GitHubApi } from './github/githubApi'
import { GitHubLibrary } from './github/githubLibrary'
import { HealthMonitor } from './health/healthMonitor'
import { MachineMonitor } from './machines/machineMonitor'
import type { MachineVault } from './machines/machineVault'
import { sshLink } from './machines/sshLink'
import type { Fetch } from './net/http'
import type { Preferences } from './preferences'
import type { TokenVault } from './secrets'
import type { Workspace } from './workspace'

export interface RealWorkspaceParts {
  /** Where this PC keeps its copy. */
  folder: string
  fetch: Fetch
  isOnline: () => boolean
  now: () => Date
  addresses: ServiceAddresses
  preferences: Preferences
  vault: TokenVault
  machineVault: MachineVault
  /** Time between two requests to UptimeRobot. */
  uptimeRobotPaceMs: number
  onChange: () => void
}

export interface ServiceAddresses {
  github: string
  healthchecks: string
  uptimeRobot: string
}

/** The owner's projects, from the data repository and the copy on this PC. */
export class RealWorkspace implements Workspace {
  readonly #parts: RealWorkspaceParts
  readonly #connections: Connections
  readonly #sync: DataSync
  readonly #library: GitHubLibrary
  readonly #health: HealthMonitor
  readonly machines: MachineMonitor

  constructor(parts: RealWorkspaceParts) {
    this.#parts = parts
    const { folder, preferences, onChange } = parts
    this.#connections = new Connections(parts.vault, onChange)
    this.#sync = new DataSync({
      folder,
      preferences,
      connections: this.#connections,
      api: () => this.#github('data'),
      onChange: () => {
        onChange()
        void this.#library.catchUp()
        void this.#health.catchUp()
        this.machines.catchUp()
      }
    })
    this.#library = new GitHubLibrary({
      folder,
      connections: this.#connections,
      api: () => this.#github('github'),
      projects: () => this.store.read().projects,
      onChange
    })
    this.#health = new HealthMonitor({
      ...parts,
      connections: this.#connections,
      projects: () => this.store.read().projects,
      slowThresholdMs: () => this.store.read().settings.slowThresholdMs
    })
    this.machines = new MachineMonitor({
      ...parts,
      vault: parts.machineVault,
      link: sshLink,
      names: () => this.store.read().projects.flatMap(({ machine }) => machine ?? [])
    })
  }

  #github(kind: 'data' | 'github'): GitHubApi | null {
    const token = this.#parts.vault.get(kind)
    return token === null ? null : new GitHubApi(this.#parts.fetch, this.#parts.addresses.github, token)
  }

  get store(): DataStore {
    return this.#sync.store
  }

  health(project: Project): HealthView {
    return this.#health.health(project)
  }

  history(project: Project): HistoryView | null {
    return this.#health.history(project)
  }

  release(project: Project): ReleaseView | null {
    if (project.version.source === 'github') return this.#library.release(project.repository)
    return project.version.value === '' ? null : { version: project.version.value, publishedAt: null }
  }

  signals(): SignalView[] | null {
    return this.#health.signals()
  }

  network(): 'online' | 'offline' {
    return this.#health.network
  }

  checks(): { running: boolean; lastAt: string | null } {
    return this.#health.checks()
  }

  connections(): ConnectionsView {
    return {
      encryption: this.#parts.vault.available,
      tokens: this.#connections.view(),
      dataRepository: this.#sync.repository,
      dataProblem: this.#sync.problem
    }
  }

  sync(): SyncView {
    return this.#sync.view()
  }

  start(): void {
    this.#sync.start()
    this.#library.start()
    this.#health.start()
    this.machines.start()
  }

  stop(): void {
    this.#sync.stop()
    this.#library.stop()
    this.#health.stop()
    this.machines.stop()
  }

  runChecks(): Promise<void> {
    return this.#health.run()
  }

  synchronize(): Promise<void> {
    return this.#sync.run()
  }

  async saveToken(kind: TokenKind, token: string): Promise<void> {
    await this.#parts.vault.save(kind, token)
    this.#connections.set(kind, 'checking', null)
    // The answer comes later, as the state of the token.
    this.#verify(kind)
  }

  #verify(kind: TokenKind): void {
    if (kind === 'data') void this.#sync.run()
    if (kind === 'github') void this.#library.refresh()
    if (kind === 'healthchecks') void this.#health.run()
    if (kind === 'uptimerobot') void this.#health.watch()
  }

  removeToken(kind: TokenKind): Promise<void> {
    this.#connections.forget(kind)
    if (kind === 'data') this.#sync.disconnect()
    if (kind === 'healthchecks' || kind === 'uptimerobot') this.#health.forget(kind)
    return Promise.resolve()
  }

  chooseDataRepository(fullName: string): Promise<void> {
    return this.#sync.choose(fullName)
  }
}
