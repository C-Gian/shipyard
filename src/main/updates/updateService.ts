import type { UpdateState } from '../../shared/state'

export interface AvailableUpdate {
  version: string
  bytes: number
}

/** The program that really talks to GitHub, or a fake one in tests and development. */
export interface Updater {
  /** The newer version, or null when this is the latest. */
  check(): Promise<AvailableUpdate | null>
  download(onPercent: (percent: number) => void, signal: AbortSignal): Promise<void>
  restart(): void
}

/** The steps of an update. Every one of them starts with a click. */
export class UpdateService {
  #state: UpdateState = { step: 'idle' }
  #available: AvailableUpdate | null = null
  #abort: AbortController | null = null

  constructor(
    private readonly updater: Updater,
    private readonly onChange: () => void,
    private readonly now: () => Date = () => new Date()
  ) {}

  get state(): UpdateState {
    return this.#state
  }

  #set(state: UpdateState): void {
    this.#state = state
    this.onChange()
  }

  async check(): Promise<void> {
    if (['checking', 'downloading', 'ready'].includes(this.#state.step)) return
    this.#set({ step: 'checking' })
    try {
      this.#available = await this.updater.check()
      this.#set(
        this.#available
          ? { step: 'available', ...this.#available }
          : { step: 'current', checkedAt: this.now().toISOString() }
      )
    } catch {
      this.#set({ step: 'failed', during: 'check' })
    }
  }

  async download(): Promise<void> {
    const update = this.#available
    const canStart =
      this.#state.step === 'available' ||
      (this.#state.step === 'failed' && this.#state.during === 'download')
    if (!update || !canStart) return
    const abort = new AbortController()
    this.#abort = abort
    this.#set({ step: 'downloading', ...update, percent: 0 })
    try {
      await this.updater.download((percent) => {
        if (abort.signal.aborted) return
        const whole = Math.max(0, Math.min(100, Math.floor(percent)))
        if (this.#state.step !== 'downloading' || whole === this.#state.percent) return
        this.#set({ step: 'downloading', ...update, percent: whole })
      }, abort.signal)
      if (!abort.signal.aborted) this.#set({ step: 'ready', version: update.version })
    } catch {
      if (!abort.signal.aborted) this.#set({ step: 'failed', during: 'download' })
    }
  }

  cancel(): void {
    if (this.#state.step !== 'downloading' || !this.#available) return
    this.#abort?.abort()
    this.#set({ step: 'available', ...this.#available })
  }

  restart(): void {
    if (this.#state.step === 'ready') this.updater.restart()
  }
}
