import type { ConnectionsView, SyncView } from '../../shared/state'
import type { Connections } from '../connections'
import { ReadOnlyError, type GitHubApi } from '../github/githubApi'
import { HttpError, NetworkError } from '../net/http'
import type { Preferences } from '../preferences'
import type { DataStore } from './dataStore'
import { moveInto, openLocalCopy } from './localCopy'
import { synchronize } from './synchronizer'

const everyMs = 2 * 60_000
const afterChangeMs = 1500

/** GitHub could not be asked right now. */
export class OfflineError extends Error {}
export class TokenRejectedError extends Error {}

interface DataSyncParts {
  folder: string
  preferences: Preferences
  connections: Connections
  /** Null without the token for the data repository. */
  api: () => GitHubApi | null
  onChange: () => void
}

/** Keeps the copy on this PC and the data repository together. */
export class DataSync {
  readonly #parts: DataSyncParts
  #store: DataStore
  #state: SyncView['state'] = 'off'
  #lastAt: string | null = null
  #problem: ConnectionsView['dataProblem'] = null
  /** A repository that was asked for and refused. Shown, never used. */
  #refused: string | null = null
  #running: Promise<void> | null = null
  #soon: NodeJS.Timeout | null = null
  #timer: NodeJS.Timeout | null = null
  #stopped = false

  constructor(parts: DataSyncParts) {
    this.#parts = parts
    this.#store = this.#open(parts.preferences.value.dataRepository)
  }

  get store(): DataStore {
    return this.#store
  }

  get repository(): string | null {
    return this.#refused ?? this.#parts.preferences.value.dataRepository
  }

  /** The one that holds the data, whatever was asked for later. */
  get repositoryInUse(): string | null {
    return this.#parts.preferences.value.dataRepository
  }

  get problem(): ConnectionsView['dataProblem'] {
    return this.#problem
  }

  view(): SyncView {
    const store = this.#store
    return {
      state: this.#state,
      lastAt: this.#lastAt,
      pending: store.pending().length,
      conflicts: store.conflicts().map((path) => ({
        path,
        mine: store.text(path),
        theirs: store.entry(path)?.conflict?.theirs?.text ?? null
      })),
      broken: store.read().broken
    }
  }

  #open(repository: string | null): DataStore {
    return openLocalCopy(this.#parts.folder, repository, () => {
      this.#parts.onChange()
      // A change made here goes out soon. Those made by the synchronisation do not count.
      if (!this.#running) this.#runSoon()
    })
  }

  start(): void {
    this.#timer = setInterval(() => void this.run(), everyMs)
    void this.run()
  }

  stop(): void {
    this.#stopped = true
    if (this.#timer) clearInterval(this.#timer)
    if (this.#soon) clearTimeout(this.#soon)
  }

  #runSoon(): void {
    if (this.#stopped) return
    if (this.#soon) clearTimeout(this.#soon)
    this.#soon = setTimeout(() => void this.run(), afterChangeMs)
  }

  /** One round at a time. Asking during a round waits for it. */
  run(): Promise<void> {
    if (this.#stopped) return Promise.resolve()
    this.#running ??= this.#round().finally(() => {
      this.#running = null
      const waiting = this.#store.pending().some((path) => !this.#store.entry(path)?.conflict)
      if (waiting && this.#state === 'synced') this.#runSoon()
      this.#parts.onChange()
    })
    return this.#running
  }

  #set(state: SyncView['state'], problem = this.#problem): void {
    this.#state = state
    this.#problem = problem
    this.#parts.onChange()
  }

  async #round(): Promise<void> {
    const { connections, preferences } = this.#parts
    const api = this.#parts.api()
    const repository = preferences.value.dataRepository
    // With a repository, the migration waits for what the other PCs already did.
    if (repository === null) this.#store.migrateFiles()
    if (!api) {
      this.#set('off')
      return
    }
    if (repository === null) {
      this.#set('off')
      // Nothing to read yet, but the token can be tried.
      await api.checkToken().then(
        () => {
          connections.set('data', 'connected', api.expiresAt)
        },
        (error: unknown) => {
          connections.failed('data', error)
        }
      )
      return
    }
    this.#set('syncing')
    try {
      // Every time: a repository can become public, and then nothing more goes there.
      const info = await api.repository(repository)
      connections.set('data', 'connected', api.expiresAt)
      if (!info) {
        this.#set('failed', 'not-found')
        return
      }
      if (!info.isPrivate) {
        this.#set('failed', 'public')
        return
      }
      const { fullName, branch } = info
      await synchronize(this.#store, {
        list: () => api.files(fullName, branch),
        read: (sha) => api.read(fullName, sha),
        write: (path, text, sha) => api.write(fullName, path, text, sha),
        delete: (path, sha) => api.delete(fullName, path, sha)
      })
      this.#lastAt = new Date().toISOString()
      // The one in use works: a refused one has been shown long enough.
      this.#refused = null
      this.#set('synced', null)
    } catch (error) {
      if (error instanceof ReadOnlyError) this.#set('failed', 'read-only')
      else {
        connections.failed('data', error)
        this.#set(error instanceof NetworkError ? 'offline' : 'failed')
      }
    }
  }

  /** Uses another repository, only if it exists and is private. */
  async choose(repository: string): Promise<void> {
    const { connections, preferences } = this.#parts
    const api = this.#parts.api()
    if (!api) throw new TokenRejectedError()
    let info
    try {
      info = await api.repository(repository)
    } catch (error) {
      connections.failed('data', error)
      if (error instanceof HttpError && error.status === 401) throw new TokenRejectedError()
      throw new OfflineError()
    }
    connections.set('data', 'connected', api.expiresAt)
    if (!info?.isPrivate) {
      this.#refused = repository
      this.#set(this.#state, info ? 'public' : 'not-found')
      return
    }
    await this.#running
    this.#refused = null
    this.#problem = null
    if (info.fullName.toLowerCase() !== preferences.value.dataRepository?.toLowerCase()) {
      const before = preferences.value.dataRepository
      preferences.update({ dataRepository: info.fullName })
      const old = this.#store
      this.#store = this.#open(info.fullName)
      // Only what was written before connecting comes along: a repository keeps its own data.
      if (before === null) moveInto(old, this.#store)
    }
    await this.run()
  }

  /** The token is gone: the copy on this PC stays. */
  disconnect(): void {
    this.#set('off', null)
  }
}
