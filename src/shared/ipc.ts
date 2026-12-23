// Names and types shared by main, preload and interface.
// No runtime dependencies here: the sandboxed preload cannot load packages.
import type { Command } from './commands'
import type { AppState } from './state'

export const channels = {
  getState: 'state:get',
  stateChanged: 'state:changed',
  command: 'command'
} as const

export type CommandResult = { ok: true } | { ok: false; error: string }

/** Everything the interface can do with the main process: exposed as `window.shipyard`. */
export interface ShipyardApi {
  getState(): Promise<AppState>
  /** Returns the function that stops listening. */
  onState(listener: (state: AppState) => void): () => void
  run(command: Command): Promise<CommandResult>
}
