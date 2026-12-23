import { useSyncExternalStore } from 'react'
import type { Command } from '../../../shared/commands'
import type { CommandResult } from '../../../shared/ipc'
import type { AppState } from '../../../shared/state'

let current: AppState | null = null
const listeners = new Set<() => void>()

function receive(state: AppState): void {
  current = state
  for (const listener of listeners) listener()
}

/** Call once, before drawing the interface. */
export async function connect(): Promise<void> {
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
