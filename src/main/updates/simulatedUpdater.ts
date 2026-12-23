import { setTimeout as wait } from 'node:timers/promises'
import type { Updater } from './updateService'

export const simulatedUpdates = ['none', 'available', 'check-fails', 'download-fails'] as const
export type SimulatedUpdate = (typeof simulatedUpdates)[number]

/** For development and tests: an app that is not installed cannot update itself. */
export function simulatedUpdater(kind: SimulatedUpdate): Updater {
  return {
    async check() {
      await wait(300)
      if (kind === 'check-fails') throw new Error('Simulated')
      return kind === 'none' ? null : { version: '9.9.9', bytes: 48_000_000 }
    },
    async download(onPercent, signal) {
      for (let percent = 0; percent <= 100; percent += 4) {
        await wait(60, undefined, { signal })
        if (kind === 'download-fails' && percent > 40) throw new Error('Simulated')
        onPercent(percent)
      }
    },
    restart() {
      // Nothing to install.
    }
  }
}
