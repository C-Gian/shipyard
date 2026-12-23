import { app } from 'electron'
import { demoScenarios, type DemoScenario } from './demo/demoData'
import { simulatedUpdates, type SimulatedUpdate } from './updates/simulatedUpdater'

/** Switches for development and tests. An installed app ignores all of them. */
export interface LaunchOptions {
  simulatedUpdate: SimulatedUpdate
  /** `--demo=<scenario>` starts in demo mode, in one of the situations of the design. */
  demo: DemoScenario | null
  /** `--now=<ISO date>` moves the clock, so that screenshots never change. */
  clockOffsetMs: number
  /** `--services=<address>` replaces every online service with a fake one on this PC. */
  fakeServices: string | null
}

export function launchOptions(): LaunchOptions {
  const value = (name: string): string => (app.isPackaged ? '' : app.commandLine.getSwitchValue(name))
  const now = Date.parse(value('now'))
  return {
    simulatedUpdate: simulatedUpdates.find((kind) => kind === value('simulate-update')) ?? 'none',
    demo: demoScenarios.find((scenario) => scenario === value('demo')) ?? null,
    fakeServices: /^http:\/\/127\.0\.0\.1:\d+$/.test(value('services')) ? value('services') : null,
    clockOffsetMs: Number.isNaN(now) ? 0 : now - Date.now()
  }
}
