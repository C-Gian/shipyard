import { useSyncExternalStore } from 'react'
import type { Command } from '../../../shared/commands'
import type { CommandResult } from '../../../shared/ipc'
import type { AppState } from '../../../shared/state'

let current: AppState | null = null
const listeners = new Set<() => void>()

let beforeDrawing: (state: AppState) => void = () => undefined

function receive(state: AppState): void {
  beforeDrawing(state)
  current = state
  for (const listener of listeners) listener()
}

/** Call once, before drawing the interface. */
export async function connect(onState: (state: AppState) => void): Promise<void> {
  beforeDrawing = onState
  window.shipyard.onState(receive)
  receive(await window.shipyard.getState())
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useAppState(): AppState {
  const state = useSyncExternalStore(subscribe, () => current)
  if (!state) throw new Error('The interface was drawn before connect()')
  return state
}

export function run(command: Command): Promise<CommandResult> {
  return window.shipyard.run(command)
}
