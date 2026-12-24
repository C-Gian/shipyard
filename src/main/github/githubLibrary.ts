import { join } from 'node:path'
import { z } from 'zod'
import type { Project } from '../../shared/model'
import type { ReleaseView } from '../../shared/state'
import type { Connections } from '../connections'
import { readJson, writeJson } from '../data/jsonFile'
import { HttpError, inGroups } from '../net/http'
import type { GitHubApi } from './githubApi'

const everyMs = 15 * 60_000

const cacheSchema = z.object({
  releases: z.record(z.string(), z.object({ version: z.string(), publishedAt: z.string().nullable() }).nullable())
})

interface GitHubLibraryParts {
  folder: string
  connections: Connections
  /** Null without the read-only token. */
  api: () => GitHubApi | null
  projects: () => readonly Project[]
  onChange: () => void
}

/** The latest release of the projects that follow one, read with the read-only token. */
export class GitHubLibrary {
  readonly #parts: GitHubLibraryParts
  readonly #path: string
  #cache: z.infer<typeof cacheSchema>
  #timer: NodeJS.Timeout | null = null
  #running = false

  constructor(parts: GitHubLibraryParts) {
    this.#parts = parts
    this.#path = join(parts.folder, 'github.json')
    const saved = cacheSchema.safeParse(readJson(this.#path))
    this.#cache = saved.success ? saved.data : { releases: {} }
  }

  start(): void {
    this.#timer = setInterval(() => void this.refresh(), everyMs)
    void this.refresh()
  }

  stop(): void {
    if (this.#timer) clearInterval(this.#timer)
  }

  release(repository: string | null): ReleaseView | null {
    return repository === null ? null : (this.#cache.releases[repository.toLowerCase()] ?? null)
  }

  /** Repositories whose release is shown and has never been read. */
  #unread(): string[] {
    return this.#followed().filter((name) => !(name in this.#cache.releases))
  }

  #followed(): string[] {
    const names = this.#parts.projects().flatMap(({ version, repository }) =>
      version.source === 'github' && repository !== null ? [repository.toLowerCase()] : []
    )
    return [...new Set(names)]
  }

  /** After a project changed: reads its release, if it is not known. */
  async catchUp(): Promise<void> {
    if (this.#unread().length > 0) await this.#work((api) => this.#readReleases(api, this.#unread()))
  }

  async refresh(): Promise<void> {
    await this.#work(async (api) => {
      await api.checkToken()
      this.#parts.connections.set('github', 'connected', api.expiresAt)
      this.#parts.onChange()
      await this.#readReleases(api, this.#followed())
    })
  }

  async #work(task: (api: GitHubApi) => Promise<void>): Promise<void> {
    const api = this.#parts.api()
    if (!api || this.#running) return
    this.#running = true
    try {
      await task(api)
    } catch (error) {
      this.#parts.connections.failed('github', error)
    } finally {
      this.#running = false
      writeJson(this.#path, this.#cache)
      this.#parts.onChange()
    }
  }

  async #readReleases(api: GitHubApi, names: readonly string[]): Promise<void> {
    await inGroups(names, 4, async (name) => {
      try {
        this.#cache.releases[name] = await api.latestRelease(name)
      } catch (error) {
        // One repository in trouble does not stop the others; a refused token does.
        if (!(error instanceof HttpError) || error.status === 401) throw error
      }
    })
  }
}
