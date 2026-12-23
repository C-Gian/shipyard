import { isMonitored, type Project } from '../shared/model'
import {
  noHealth,
  type ConnectionsView,
  type HealthView,
  type HistoryView,
  type ReleaseView,
  type RepositoryView,
  type SignalView,
  type SyncView,
  type TokenKind
} from '../shared/state'
import { Connections } from './connections'
import type { DataStore } from './data/dataStore'
import { DataSync } from './data/dataSync'
import { GitHubApi } from './github/githubApi'
import { GitHubLibrary } from './github/githubLibrary'
import type { Fetch } from './net/http'
import type { Preferences } from './preferences'
import type { TokenVault } from './secrets'
import type { Workspace } from './workspace'

export interface RealWorkspaceParts {
  /** Where this PC keeps its copy. */
  folder: string
  fetch: Fetch
  addresses: ServiceAddresses
  preferences: Preferences
  vault: TokenVault
  onChange: () => void
}

export interface ServiceAddresses {
  github: string
}

/** The owner's projects, from the data repository and the copy on this PC. */
export class RealWorkspace implements Workspace {
  readonly #parts: RealWorkspaceParts
  readonly #connections: Connections
  readonly #sync: DataSync
  readonly #library: GitHubLibrary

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
      }
    })
    this.#library = new GitHubLibrary({
      folder,
      connections: this.#connections,
      api: () => this.#github('github'),
      projects: () => this.store.read().projects,
      onChange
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
    return isMonitored(project) ? { ...noHealth, kind: 'unknown' } : noHealth
  }

  history(): HistoryView | null {
    return null
  }

  release(project: Project): ReleaseView | null {
    if (project.version.source === 'github') return this.#library.release(project.repository)
    return project.version.value === '' ? null : { version: project.version.value, publishedAt: null }
  }

  repositories(): RepositoryView[] | null {
    return this.#library.repositories(this.#sync.repository)
  }

  newRepositories(): string[] {
    return this.#library.newRepositories(this.store.read().settings.ignoredRepositories, this.#sync.repository)
  }

  signals(): SignalView[] | null {
    return null
  }

  network(): 'online' | 'offline' {
    return 'online'
  }

  checks(): { running: boolean; lastAt: string | null } {
    return { running: false, lastAt: null }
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
  }

  stop(): void {
    this.#sync.stop()
    this.#library.stop()
  }

  runChecks(): Promise<void> {
    return Promise.resolve()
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
  }

  removeToken(kind: TokenKind): Promise<void> {
    this.#connections.forget(kind)
    if (kind === 'data') this.#sync.disconnect()
    return Promise.resolve()
  }

  chooseDataRepository(fullName: string): Promise<void> {
    return this.#sync.choose(fullName)
  }
}
