import { join } from 'node:path'
import { z } from 'zod'
import {
  diskUsedPercent,
  machineAlerts,
  machineHours,
  machineId,
  machineLimits,
  machineReadingSchema,
  memoryUsedPercent,
  type MachineGuide,
  type MachineHour,
  type MachineReading,
  type MachineView
} from '../../shared/machine'
import { DataError } from '../data/dataStore'
import { readJson, writeJson } from '../data/jsonFile'
import type { MachineVault, SavedMachine } from './machineVault'
import { fingerprint, MachineError, type MachineLink, type Target } from './sshLink'

const second = 1000
const minute = 60 * second
const hour = 60 * minute
const tickMs = 30 * second
/** What nobody is looking at. */
const restMs = 5 * minute
/** Timers are never exact. */
const slack = 5 * second
/** After this long, the average since the last reading says nothing about now. */
const longestStep = 12 * minute

/** Sums of one hour. Only percentages: nothing here says which machine it is on the network. */
const hourSchema = z.object({
  memory: z.number(),
  disk: z.number(),
  processor: z.number(),
  count: z.int().min(1)
})
type HourSums = z.infer<typeof hourSchema>
const historySchema = z.record(z.string(), z.record(z.string(), hourSchema))
export type MachineHistory = z.infer<typeof historySchema>

export interface MachineStatus {
  triedAt: number | null
  problem: MachineView['problem']
  reading: MachineReading | null
  readAt: number | null
  processor: number | null
  /** The start of the time it has been busy without a break. */
  busySince: number | null
  /** The machine showed another key. */
  changed: boolean
  /** A key waiting for the owner. */
  shown: Buffer | null
  /** The owner said it was not the right one. */
  rejected: boolean
  running: Promise<void> | null
}

/** What was known before starting, in the demo. */
export interface MachineSeed {
  history: MachineHistory
  status: Record<string, Partial<MachineStatus>>
}

const newStatus = (): MachineStatus => ({
  triedAt: null,
  problem: null,
  reading: null,
  readAt: null,
  processor: null,
  busySince: null,
  changed: false,
  shown: null,
  rejected: false,
  running: null
})

export interface MachineMonitorParts {
  /** Null keeps everything in memory. */
  folder: string | null
  vault: MachineVault
  link: MachineLink
  /** The machines named by the projects. */
  names: () => readonly string[]
  /** False only when this PC surely has no network. */
  isOnline: () => boolean
  now: () => Date
  onChange: () => void
  seed?: MachineSeed
}

/** Reads the machines while Shipyard is open. A failed reading never says that a project is down. */
export class MachineMonitor {
  readonly #parts: MachineMonitorParts
  readonly #path: string | null
  readonly #status = new Map<string, MachineStatus>()
  readonly #stop = new AbortController()
  #history: MachineHistory
  #watched: string | null = null
  #timer: NodeJS.Timeout | null = null

  constructor(parts: MachineMonitorParts) {
    this.#parts = parts
    this.#path = parts.folder === null ? null : join(parts.folder, 'machine-history.json')
    const saved = historySchema.safeParse(this.#path === null ? null : readJson(this.#path))
    this.#history = parts.seed?.history ?? (saved.success ? saved.data : {})
    for (const [id, status] of Object.entries(parts.seed?.status ?? {})) this.#status.set(id, { ...newStatus(), ...status })
  }

  start(): void {
    this.#timer = setInterval(() => {
      this.catchUp()
    }, tickMs)
    this.catchUp()
  }

  stop(): void {
    this.#stop.abort()
    if (this.#timer) clearInterval(this.#timer)
  }

  #now(): number {
    return this.#parts.now().getTime()
  }

  #of(id: string): MachineStatus {
    let status = this.#status.get(id)
    if (!status) this.#status.set(id, (status = newStatus()))
    return status
  }

  /** One for each machine, with the name of the first project that uses it. */
  #named(): Map<string, string> {
    const named = new Map<string, string>()
    for (const name of this.#parts.names()) if (!named.has(machineId(name))) named.set(machineId(name), name)
    return named
  }

  views(): MachineView[] {
    return [...this.#named()]
      .map(([id, name]) => this.#view(id, name))
      .sort((a, b) => a.name.localeCompare(b.name))
  }

  #view(id: string, name: string): MachineView {
    const { vault } = this.#parts
    const saved = vault.get(id)
    const status = this.#of(id)
    const { reading, readAt, busySince, changed, shown, rejected } = status
    const now = this.#now()
    const step = !saved ? 'none' : changed ? 'changed' : saved.hostKey === null ? 'connecting' : 'connected'
    const guide: MachineGuide | null = !saved
      ? { which: 'install', step: 'data' }
      : (saved.guide ?? (step === 'connecting' ? { which: 'install', step: 'login' } : null))
    const problem = saved?.suspended ? 'refused' : status.problem
    const key = shown ?? (step === 'connected' && saved?.hostKey ? Buffer.from(saved.hostKey, 'base64') : null)
    // One missed round does not take a warning away. An old reading warns about nothing.
    const fresh = reading !== null && readAt !== null && now - readAt < 2 * restMs + minute
    const busy = busySince !== null && readAt !== null && readAt - busySince >= 5 * minute - slack
    return {
      id,
      name,
      step,
      guide,
      setup:
        saved && vault.publicKey !== null && (guide !== null || problem === 'refused')
          ? { address: saved.address, port: saved.port, user: saved.user, owner: saved.owner, publicKey: vault.publicKey }
          : null,
      fingerprint: guide && key ? fingerprint(key) : null,
      rejected,
      busy: status.running !== null,
      problem,
      reading,
      readAt: readAt === null ? null : new Date(readAt).toISOString(),
      processor: status.processor,
      alerts: changed ? [{ what: 'identity', level: 'red' }] : fresh ? machineAlerts(reading, busy) : [],
      hours: this.#hours(id, now)
    }
  }

  #hours(id: string, now: number): MachineHour[] {
    const saved = this.#history[id] ?? {}
    return Array.from({ length: machineHours }, (_, index) => {
      const start = hourOf(now - (machineHours - 1 - index) * hour)
      const sums = saved[start]
      return {
        start,
        memory: sums ? sums.memory / sums.count : null,
        disk: sums ? sums.disk / sums.count : null,
        processor: sums ? sums.processor / sums.count : null
      }
    })
  }

  #target(saved: SavedMachine): Target {
    const { privateKey } = this.#parts.vault
    if (privateKey === null) throw new DataError('not-found')
    return { address: saved.address, port: saved.port, user: saved.user, privateKey }
  }

  #known(name: string): { id: string; saved: SavedMachine; status: MachineStatus } {
    const id = machineId(name)
    const saved = this.#parts.vault.get(id)
    if (!saved) throw new DataError('not-found')
    return { id, saved, status: this.#of(id) }
  }

  /** Nothing is contacted yet: first the command has to be run there. */
  async connect(name: string, to: Pick<SavedMachine, 'address' | 'port' | 'user' | 'owner'>): Promise<void> {
    const id = machineId(name)
    const { vault } = this.#parts
    const guide: MachineGuide = { which: 'install', step: 'login' }
    const saved = vault.get(id)
    if (saved && samePlace(saved, to)) {
      // The guide only went back to look: a key already confirmed is still the right one.
      await vault.update(id, { user: to.user, owner: to.owner, guide })
      this.#of(id).rejected = false
      return
    }
    await vault.save(id, { ...to, hostKey: null, suspended: false, guide })
    this.#status.set(id, newStatus())
  }

  async setOwner(name: string, owner: string): Promise<void> {
    await this.#parts.vault.update(this.#known(name).id, { owner })
  }

  async setGuide(name: string, guide: MachineGuide | null): Promise<void> {
    const { id, saved } = this.#known(name)
    // The last step reads: it needs a confirmed key.
    if (guide?.which === 'install' && guide.step === 'finish' && saved.hostKey === null) throw new DataError('conflict')
    await this.#parts.vault.update(id, { guide })
  }

  /** Not its key: nothing was sent, and nothing is connected. */
  async reject(name: string): Promise<void> {
    const { id, saved, status } = this.#known(name)
    status.shown = null
    status.rejected = true
    await this.#parts.vault.update(id, { guide: saved.hostKey === null ? { which: 'install', step: 'data' } : null })
  }

  async askKey(name: string): Promise<void> {
    const { id, saved } = this.#known(name)
    const key = await this.#parts.link.hostKey(this.#target(saved), this.#stop.signal)
    // Forgotten or moved in the meantime.
    const current = this.#parts.vault.get(id)
    if (current && samePlace(current, saved)) this.#of(id).shown = key
  }

  async trust(name: string, confirmed: string): Promise<void> {
    const { id, status } = this.#known(name)
    // Exactly the key that was on screen, not one that came later.
    if (!status.shown || fingerprint(status.shown) !== confirmed) throw new DataError('conflict')
    await this.#parts.vault.update(id, {
      hostKey: status.shown.toString('base64'),
      suspended: false,
      guide: { which: 'install', step: 'finish' }
    })
    this.#status.set(id, newStatus())
    await this.read(name)
  }

  async forget(name: string): Promise<void> {
    const id = machineId(name)
    await this.#parts.vault.forget(id)
    this.#status.delete(id)
    this.#history = Object.fromEntries(Object.entries(this.#history).filter(([each]) => each !== id))
    this.#save()
  }

  watch(name: string | null): void {
    this.#watched = name === null ? null : machineId(name)
    this.catchUp()
  }

  /**
   * Reads what is due: every 30 seconds the one on screen, every 5 minutes the others.
   * Never one that refused the key: trying on and on looks like an attack to the machine.
   */
  catchUp(): void {
    if (this.#stop.signal.aborted || !this.#parts.isOnline()) return
    const now = this.#now()
    for (const [id, name] of this.#named()) {
      const { triedAt, problem } = this.#of(id)
      if (problem === 'refused' || this.#parts.vault.get(id)?.suspended) continue
      const every = id === this.#watched ? tickMs : restMs
      if (triedAt === null || now - triedAt >= every - slack) void this.read(name)
    }
  }

  /** One reading at a time. It never fails: what went wrong is in the view. */
  read(name: string): Promise<void> {
    const id = machineId(name)
    const saved = this.#parts.vault.get(id)
    const status = this.#of(id)
    if (this.#stop.signal.aborted || !saved || saved.hostKey === null || status.changed) return Promise.resolve()
    if (!status.running) {
      status.running = this.#read(id, saved, saved.hostKey, status).finally(() => {
        status.running = null
        if (!this.#stop.signal.aborted) this.#parts.onChange()
      })
      this.#parts.onChange()
    }
    return status.running
  }

  async #read(id: string, saved: SavedMachine, hostKey: string, status: MachineStatus): Promise<void> {
    status.triedAt = this.#now()
    try {
      const text = await this.#parts.link.read(this.#target(saved), Buffer.from(hostKey, 'base64'), this.#stop.signal)
      const reading = readingOf(text)
      if (this.#status.get(id) !== status) return
      this.#record(id, status, reading)
      status.problem = null
      await this.#suspend(id, false)
    } catch (error) {
      if (this.#stop.signal.aborted) return
      if (error instanceof MachineError && error.code === 'changed') {
        status.changed = true
        return
      }
      status.problem = error instanceof MachineError && error.code !== 'changed' ? error.code : 'unreachable'
      if (this.#status.get(id) === status) await this.#suspend(id, status.problem === 'refused')
    }
  }

  async #suspend(id: string, suspended: boolean): Promise<void> {
    if ((this.#parts.vault.get(id)?.suspended ?? false) === suspended) return
    // If it cannot be saved, it still holds until Shipyard is closed.
    await this.#parts.vault.update(id, { suspended }).catch(() => undefined)
  }

  #record(id: string, status: MachineStatus, reading: MachineReading): void {
    const now = this.#now()
    const { reading: before, readAt } = status
    const total = before ? reading.cpu.total - before.cpu.total : 0
    const idle = before ? reading.cpu.idle - before.cpu.idle : 0
    // After a restart the counters start again.
    const continues = readAt !== null && now - readAt <= longestStep && total > 0 && idle >= 0
    const processor = continues ? Math.min(100, Math.max(0, 100 * (1 - idle / total))) : reading.cpu.now
    if (!continues || processor <= machineLimits.processor) status.busySince = null
    else status.busySince ??= readAt
    status.reading = reading
    status.readAt = now
    status.processor = processor
    this.#remember(id, now, reading, processor)
  }

  #remember(id: string, now: number, reading: MachineReading, processor: number): void {
    const oldest = hourOf(now - (machineHours - 1) * hour)
    const hours = Object.fromEntries(Object.entries(this.#history[id] ?? {}).filter(([start]) => start >= oldest))
    const start = hourOf(now)
    const sums: HourSums = hours[start] ?? { memory: 0, disk: 0, processor: 0, count: 0 }
    hours[start] = {
      memory: sums.memory + memoryUsedPercent(reading),
      disk: sums.disk + diskUsedPercent(reading),
      processor: sums.processor + processor,
      count: sums.count + 1
    }
    this.#history = { ...this.#history, [id]: hours }
    this.#save()
  }

  #save(): void {
    if (this.#path !== null) writeJson(this.#path, this.#history)
  }
}

const samePlace = (a: Pick<SavedMachine, 'address' | 'port'>, b: Pick<SavedMachine, 'address' | 'port'>): boolean =>
  a.address === b.address && a.port === b.port

function hourOf(time: number): string {
  return new Date(Math.floor(time / hour) * hour).toISOString()
}

function readingOf(text: string): MachineReading {
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    throw new MachineError('invalid')
  }
  const reading = machineReadingSchema.safeParse(json)
  if (!reading.success) throw new MachineError('invalid')
  return reading.data
}
