import { app } from 'electron'
import { simulatedUpdates, type SimulatedUpdate } from './updates/simulatedUpdater'

/** Switches for development and tests. An installed app ignores all of them. */
export interface LaunchOptions {
  simulatedUpdate: SimulatedUpdate
}

export function launchOptions(): LaunchOptions {
  const value = (name: string): string => (app.isPackaged ? '' : app.commandLine.getSwitchValue(name))
  const update = value('simulate-update')
  return { simulatedUpdate: simulatedUpdates.find((kind) => kind === update) ?? 'none' }
}
