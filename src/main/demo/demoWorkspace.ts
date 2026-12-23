import { isMonitored, type Project } from '../../shared/model'
import { noHealth, noToken, type ConnectionsView, type HealthView, type HistoryView, type ReleaseView, type RepositoryView, type SignalView, type SyncView } from '../../shared/state'
import { DataStore, paths, serialize } from '../data/dataStore'
import type { Workspace } from '../workspace'
import { demoData, demoRepositories, type DemoData, type DemoScenario } from './demoData'

const checkEveryMs = 60_000

/** Raised when something needs a real connection. */
export class NotInDemoError extends Error {}

/** Invented projects, kept in memory: no token, no network, nothing saved. */
export class DemoWorkspace implements Workspace {
  readonly store: DataStore
  readonly #data: DemoData
  #lastCheck: Date
  #timer: NodeJS.Timeout | null = null

  constructor(
    private readonly scenario: DemoScenario,
    private readonly now: () => Date,
    private readonly onChange: () => void
  ) {
    const data = demoData(scenario, now())
    this.#data = data
    this.#lastCheck = new Date(now().getTime() - 8000)
    const saved = (value: unknown): { base: { sha: string; text: string } } => ({
      base: { sha: 'demo', text: serialize(value) }
    })
    this.store = new DataStore(
      [
        ...data.projects.map((project) => [paths.project(project.id), saved(project)] as const),
        ...data.servers.map((server) => [paths.server(server.id), saved(server)] as const),
        [paths.billing, saved(data.billing)] as const,
        [paths.settings, saved(data.settings)] as const
      ].map(([path, entry]) => [path, entry]),
      onChange
    )
  }

  health(project: Project): HealthView {
    if (!isMonitored(project)) return noHealth
    // A check added by hand in the demo has never run: it stays unknown.
    const view = this.#data.health.get(project.id) ?? { ...noHealth, kind: 'unknown' }
    if (view.kind === 'online' && view.ms !== null && view.ms > this.store.read().settings.slowThresholdMs)
      return { ...view, kind: 'slow' }
    return view
  }

  history(project: Project): HistoryView | null {
    return project.healthCheck.kind === 'http' ? (this.#data.history.get(project.id) ?? null) : null
  }

  release(project: Project): ReleaseView | null {
    if (project.version.source !== 'manual' || project.version.value === '') return null
    return { version: project.version.value, publishedAt: this.#data.releases.get(project.id) ?? null }
  }

  repositories(): RepositoryView[] {
    return demoRepositories.map(([name, hours]) => ({
      fullName: `example/${name}`,
      updatedAt: new Date(this.now().getTime() - hours * 3_600_000).toISOString()
    }))
  }

  newRepositories(): string[] {
    const { projects, settings } = this.store.read()
    const name = 'example/shoreline-notes'
    const known = settings.ignoredRepositories.includes(name) || projects.some((p) => p.repository === name)
    return known || this.scenario === 'empty' ? [] : [name]
  }

  signals(): SignalView[] {
    return [{ key: 'demo-beacon-check', name: 'Beacon' }]
  }

  network(): 'online' | 'offline' {
    return this.scenario === 'offline' ? 'offline' : 'online'
  }

  checks(): { running: boolean; lastAt: string | null } {
    const running = this.scenario === 'loading'
    return { running, lastAt: running ? null : this.#lastCheck.toISOString() }
  }

  connections(): ConnectionsView {
    return {
      encryption: true,
      tokens: { github: noToken, data: noToken, healthchecks: noToken, uptimerobot: noToken },
      dataRepository: null,
      dataProblem: null
    }
  }

  sync(): SyncView {
    return { state: 'off', lastAt: null, pending: 0, conflicts: [], broken: this.store.read().broken }
  }

  start(): void {
    if (this.scenario === 'offline' || this.scenario === 'loading') return
    this.#timer = setInterval(() => void this.runChecks(), checkEveryMs)
  }

  stop(): void {
    if (this.#timer) clearInterval(this.#timer)
    this.#timer = null
  }

  runChecks(): Promise<void> {
    if (this.network() === 'online') {
      this.#lastCheck = this.now()
      this.onChange()
    }
    return Promise.resolve()
  }

  synchronize(): Promise<void> {
    return Promise.resolve()
  }

  saveToken(): Promise<void> {
    return Promise.reject(new NotInDemoError())
  }

  removeToken(): Promise<void> {
    return Promise.reject(new NotInDemoError())
  }

  chooseDataRepository(): Promise<void> {
    return Promise.reject(new NotInDemoError())
  }
}
