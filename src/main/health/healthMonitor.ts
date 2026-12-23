import { join } from 'node:path'
import { z } from 'zod'
import { isMonitored, type Project } from '../../shared/model'
import { noHealth, type HealthView, type HistoryPoint, type HistoryView, type SignalView } from '../../shared/state'
import type { Connections } from '../connections'
import { readJson, writeJson } from '../data/jsonFile'
import { HttpError, inGroups, NetworkError, type Fetch } from '../net/http'
import { checkAddress, type CheckResult } from './directCheck'
import { NotReadOnlyError, readSignals, type Signal } from './healthchecks'
import { addSample, historyView, recent, samplesSchema, usualMs, watchedSchema } from './history'
import { sameAddress, UptimeRobot } from './uptimeRobot'

const everyMs = 60_000
const watchedEveryMs = 30 * 60_000
/** A single failure is often only a hiccup. */
const failuresToBeDown = 2

const fileSchema = z.object({
  samples: z.record(z.string(), samplesSchema),
  watched: z.record(z.string(), watchedSchema)
})

interface Status {
  ms: number | null
  failures: number
  failingSince: string | null
}

export interface HealthMonitorParts {
  folder: string
  fetch: Fetch
  /** False only when this PC surely has no network. */
  isOnline: () => boolean
  addresses: { github: string; healthchecks: string; uptimeRobot: string }
  uptimeRobotPaceMs: number
  connections: Connections
  projects: () => readonly Project[]
  slowThresholdMs: () => number
  now: () => Date
  onChange: () => void
}

const addressOf = ({ healthCheck }: Project): string | null => (healthCheck.kind === 'http' ? healthCheck.url : null)

/** Looks after the projects while Shipyard is open. */
export class HealthMonitor {
  readonly #parts: HealthMonitorParts
  readonly #path: string
  readonly #file: z.infer<typeof fileSchema>
  readonly #status = new Map<string, Status>()
  readonly #stop = new AbortController()
  #timers: NodeJS.Timeout[] = []
  #signals: Signal[] | null = null
  #signalFailures = 0
  #network: 'online' | 'offline' = 'online'
  #lastAt: string | null = null
  #round: Promise<void> | null = null
  #watching = false
  #watchAgain = false

  constructor(parts: HealthMonitorParts) {
    this.#parts = parts
    this.#path = join(parts.folder, 'health.json')
    const saved = fileSchema.safeParse(readJson(this.#path))
    this.#file = saved.success ? saved.data : { samples: {}, watched: {} }
  }

  start(): void {
    this.#timers = [
      setInterval(() => void this.run(), everyMs),
      setInterval(() => void this.watch(), watchedEveryMs)
    ]
    void this.run()
    void this.watch()
  }

  stop(): void {
    this.#stop.abort()
    this.#timers.forEach(clearInterval)
  }

  get network(): 'online' | 'offline' {
    return this.#network
  }

  checks(): { running: boolean; lastAt: string | null } {
    return { running: this.#round !== null, lastAt: this.#lastAt }
  }

  signals(): SignalView[] | null {
    return this.#signals?.map(({ key, name }) => ({ key, name })) ?? null
  }

  health(project: Project): HealthView {
    if (!isMonitored(project)) return noHealth
    if (project.healthCheck.kind === 'healthchecks') return this.#signalHealth(project.healthCheck.key)
    const address = addressOf(project)
    const status = address === null ? undefined : this.#status.get(address)
    if (address === null || !status) return { ...noHealth, kind: 'unknown' }
    const watched = this.#file.watched[sameAddress(address)]
    const usual = usualMs(this.#file.samples[address] ?? {}, watched)
    const { ms, failures, failingSince } = status
    if (failures >= failuresToBeDown) {
      // UptimeRobot may have seen it go down before Shipyard was opened.
      const open = watched?.incidents.find(({ end }) => end === null)?.start
      const downSince = open !== undefined && failingSince !== null && Date.parse(open) < Date.parse(failingSince) ? open : failingSince
      return { ...noHealth, kind: 'down', usualMs: usual, downSince }
    }
    if (failures > 0 || ms === null) return { ...noHealth, kind: 'unknown', usualMs: usual }
    return { ...noHealth, kind: ms > this.#parts.slowThresholdMs() ? 'slow' : 'online', ms, usualMs: usual }
  }

  #signalHealth(key: string): HealthView {
    const signal = this.#signals?.find((each) => each.key === key)
    if (!signal || this.#signalFailures >= failuresToBeDown) return { ...noHealth, kind: 'unknown' }
    const { status, lastPing } = signal
    if (status === 'down') return { ...noHealth, kind: 'down', downSince: lastPing, lastSignalAt: lastPing }
    if (status === 'up' || status === 'grace')
      return { ...noHealth, kind: 'online', lastSignalAt: lastPing, late: status === 'grace' }
    return { ...noHealth, kind: 'unknown', lastSignalAt: lastPing }
  }

  history(project: Project): HistoryView | null {
    const address = addressOf(project)
    if (address === null) return null
    const { kind, ms } = this.health(project)
    const current: HistoryPoint = kind === 'down' ? 'down' : ms
    return historyView(
      this.#file.samples[address] ?? {},
      this.#file.watched[sameAddress(address)],
      current,
      this.#parts.now().getTime()
    )
  }

  /** The addresses to check. A paused or archived project is left alone. */
  #addresses(): string[] {
    return [...new Set(this.#parts.projects().filter(isMonitored).flatMap((project) => addressOf(project) ?? []))]
  }

  /** After a project changed: checks an address never seen before, without waiting. */
  async catchUp(): Promise<void> {
    if (this.#round || this.#stop.signal.aborted || this.#network === 'offline') return
    if (this.#addresses().every((address) => this.#status.has(address))) return
    void this.watch()
    await this.run()
  }

  /** One round at a time. Asking during a round waits for it. */
  run(): Promise<void> {
    if (this.#stop.signal.aborted) return Promise.resolve()
    if (!this.#round) {
      this.#round = this.#check().finally(() => {
        this.#round = null
        this.#parts.onChange()
        // Something may have been added during the round.
        void this.catchUp()
      })
      this.#parts.onChange()
    }
    return this.#round
  }

  async #check(): Promise<void> {
    const addresses = this.#addresses()
    if (!this.#parts.isOnline()) {
      this.#network = 'offline'
      return
    }
    const [results, signals] = await Promise.all([
      inGroups(addresses, 10, async (address) => [address, await checkAddress(this.#parts.fetch, address)] as const),
      this.#askSignals()
    ])
    // The owner closed Shipyard, or moved to the demo, in the meantime.
    if (this.#stop.signal.aborted) return

    const reached = signals === 'reached' || results.some(([, result]) => result.ok || result.answered)
    const tried = results.length > 0 || signals !== 'not-asked'
    if (tried && !reached && !(await this.#reachesInternet())) {
      // It is this PC: it says nothing about the projects.
      this.#network = 'offline'
      return
    }
    this.#network = 'online'
    this.#signalFailures = signals === 'unreachable' ? this.#signalFailures + 1 : 0
    const now = this.#parts.now()
    for (const [address, result] of results) this.#record(address, result, now)
    this.#lastAt = now.toISOString()
    this.#save(now.getTime())
  }

  #record(address: string, result: CheckResult, now: Date): void {
    const samples = (this.#file.samples[address] ??= {})
    if (result.ok) {
      this.#status.set(address, { ms: result.ms, failures: 0, failingSince: null })
      addSample(samples, now.getTime(), result.ms)
      return
    }
    const before = this.#status.get(address)
    const failures = (before?.failures ?? 0) + 1
    this.#status.set(address, { ms: null, failures, failingSince: before?.failingSince ?? now.toISOString() })
    if (failures >= failuresToBeDown) addSample(samples, now.getTime(), 'down')
  }

  async #reachesInternet(): Promise<boolean> {
    const result = await checkAddress(this.#parts.fetch, this.#parts.addresses.github)
    return result.ok || result.answered
  }

  async #askSignals(): Promise<'not-asked' | 'reached' | 'unreachable'> {
    const { connections, fetch, addresses } = this.#parts
    const key = connections.vault.get('healthchecks')
    if (key === null) {
      this.#signals = null
      return 'not-asked'
    }
    try {
      const signals = await readSignals(fetch, addresses.healthchecks, key)
      // The key may have been removed or replaced while waiting.
      if (connections.vault.get('healthchecks') !== key) return 'reached'
      this.#signals = signals
      connections.set('healthchecks', 'connected', null)
      return 'reached'
    } catch (error) {
      if (connections.vault.get('healthchecks') !== key) return 'reached'
      if (error instanceof NotReadOnlyError) {
        this.#signals = null
        connections.set('healthchecks', 'rejected', null)
        return 'reached'
      }
      // What a refused key said before is no longer true.
      if (error instanceof HttpError && error.status === 401) this.#signals = null
      connections.failed('healthchecks', error)
      return error instanceof NetworkError ? 'unreachable' : 'reached'
    }
  }

  /** Reads the history of UptimeRobot, slowly, and keeps it for the next time. */
  async watch(): Promise<void> {
    const { connections, fetch, addresses, uptimeRobotPaceMs, now, onChange } = this.#parts
    const key = connections.vault.get('uptimerobot')
    if (this.#watching) this.#watchAgain = true
    if (key === null || this.#watching) return
    this.#watching = true
    const robot = new UptimeRobot(fetch, addresses.uptimeRobot, key, uptimeRobotPaceMs, this.#stop.signal)
    const current = (): boolean => connections.vault.get('uptimerobot') === key && !this.#stop.signal.aborted
    try {
      const time = now().getTime()
      const monitors = await robot.monitors()
      if (!current()) return
      connections.set('uptimerobot', 'connected', null)
      const wanted = this.#addresses().map(sameAddress).filter((address) => monitors.has(address))
      this.#file.watched = Object.fromEntries(Object.entries(this.#file.watched).filter(([address]) => wanted.includes(address)))
      if (wanted.length === 0) return
      const incidents = await robot.incidents(time)
      for (const address of wanted) {
        const id = monitors.get(address)
        if (id === undefined) continue
        const watched = await robot.watched(id, incidents.get(id) ?? [], time)
        if (!current()) return
        this.#file.watched[address] = watched
        onChange()
      }
    } catch (error) {
      if (current()) connections.failed('uptimerobot', error)
    } finally {
      this.#watching = false
      if (!this.#stop.signal.aborted) {
        this.#save(now().getTime())
        onChange()
        // Another key or another project arrived in the meantime.
        if (this.#watchAgain) {
          this.#watchAgain = false
          void this.watch()
        }
      }
    }
  }

  /** Without its key, what a service said is no longer shown. */
  forget(kind: 'healthchecks' | 'uptimerobot'): void {
    if (kind === 'healthchecks') this.#signals = null
    else this.#file.watched = {}
    this.#save(this.#parts.now().getTime())
    this.#parts.onChange()
  }

  #save(now: number): void {
    const samples = Object.entries(this.#file.samples)
      .map(([address, each]) => [address, recent(each, now)] as const)
      .filter(([, each]) => Object.keys(each).length > 0)
    this.#file.samples = Object.fromEntries(samples)
    writeJson(this.#path, this.#file)
  }
}
