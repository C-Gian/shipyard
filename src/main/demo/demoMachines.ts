import type { MachineReading } from '../../shared/machine'
import { MachineVault, type SavedMachine } from '../machines/machineVault'
import type { MachineMonitorParts, MachineSeed } from '../machines/machineMonitor'
import { MachineError } from '../machines/sshLink'
import { repeatable, type DemoScenario } from './demoData'

const day = 86_400
const minute = 60_000
const hour = 60 * minute

interface Invented {
  /** Megabytes. */
  memory: [total: number, available: number]
  /** Megabytes. */
  disk: [total: number, used: number]
  /** Per cent. */
  processor: number
  cores: number
  load: [number, number, number]
  days: number
  restart: boolean
}

// Invented, like every machine here. The numbers come from the design.
const invented: Record<string, Invented> = {
  'vps-alpha': { memory: [2048, 1278], disk: [40_960, 21_197], processor: 12, cores: 2, load: [0.24, 0.31, 0.28], days: 63, restart: false },
  'vps-beta': { memory: [1024, 386], disk: [20_480, 11_776], processor: 22, cores: 1, load: [0.22, 0.27, 0.25], days: 41, restart: true },
  'vps-gamma': { memory: [4096, 2990], disk: [81_920, 18_432], processor: 7, cores: 2, load: [0.11, 0.14, 0.12], days: 12, restart: false }
}

function reading(machine: Invented, now: number): MachineReading {
  // The counters of a processor that has always been this busy.
  const total = Math.round(now / 10) * machine.cores
  const [memory, available] = machine.memory
  const [disk, used] = machine.disk
  return {
    version: 1,
    cpu: { total, idle: Math.round(total * (1 - machine.processor / 100)), now: machine.processor, cores: machine.cores },
    memory: { total: memory * 1024, available: available * 1024 },
    disk: { total: disk * 1024, used: used * 1024, available: (disk - used) * 1024 },
    load: machine.load,
    uptime: machine.days * day,
    restart: machine.restart
  }
}

function hours(id: string, machine: Invented, now: number, filling: boolean): MachineSeed['history'][string] {
  const random = repeatable(id.length * 97 + id.charCodeAt(4) * 31)
  const start = Math.floor(now / hour) * hour
  const memory = 100 - (100 * machine.memory[1]) / machine.memory[0]
  const disk = (100 * machine.disk[1]) / machine.disk[0]
  return Object.fromEntries(
    Array.from({ length: 24 }, (_, index) => [
      new Date(start - (23 - index) * hour).toISOString(),
      {
        memory: filling ? 56 + (memory - 56) * (index / 23) ** 2 + (random() - 0.5) * 3 : memory + (random() - 0.5) * 5,
        disk: disk - (23 - index) * 0.06,
        processor: Math.min(88, machine.processor * (0.6 + random() * 0.8) + (index === 12 ? 48 : 0)),
        count: 1
      }
    ])
  )
}

/** Machines that exist only here: nothing is contacted, and connecting one is only a rehearsal. */
export function demoMachines(scenario: DemoScenario, now: () => Date): Pick<MachineMonitorParts, 'folder' | 'vault' | 'link' | 'seed'> {
  const machines = structuredClone(invented)
  const time = now().getTime()
  const { 'vps-alpha': alpha, 'vps-beta': beta } = machines
  if (scenario === 'down' && beta) {
    beta.memory[1] = 96
    beta.processor = 30
  }
  if (scenario === 'slow' && alpha) {
    alpha.processor = 96
    alpha.load = [3.92, 3.4, 2.1]
  }

  const seed: MachineSeed = { history: {}, status: {} }
  const saved: Record<string, SavedMachine> = {}
  for (const [id, machine] of Object.entries(machines)) {
    const refused = scenario === 'slow' && id === 'vps-gamma'
    if (id === 'vps-gamma' && !refused) continue
    saved[id] = {
      address: `${id}.example.com`,
      port: 22,
      user: 'shipyard',
      owner: 'sailor',
      hostKey: hostKey(id).toString('base64'),
      suspended: refused,
      guide: null
    }
    if (scenario === 'loading') continue
    seed.history[id] = hours(id, machine, time, scenario === 'down' && id === 'vps-beta')
    const silent = scenario === 'slow' && id !== 'vps-alpha'
    const readAt = time - (silent ? 23 * minute : 8000)
    seed.status[id] = {
      reading: reading(machine, readAt),
      readAt,
      triedAt: time - 8000,
      processor: machine.processor,
      busySince: machine.processor > 90 ? time - 12 * minute : null,
      problem: refused ? 'refused' : silent ? 'unreachable' : null
    }
  }

  return {
    folder: null,
    vault: new MachineVault(null, null, {
      key: { private: 'demo', public: 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIInventedKeyForTheDemoItOpensNothingAtAll00 shipyard-demo' },
      machines: saved
    }),
    link: {
      hostKey: ({ address }) => Promise.resolve(hostKey(address)),
      read: ({ address }) => {
        if (scenario === 'loading') return new Promise(() => undefined)
        if (scenario === 'slow' && address.startsWith('vps-beta')) return Promise.reject(new MachineError('unreachable'))
        if (scenario === 'slow' && address.startsWith('vps-gamma')) return Promise.reject(new MachineError('refused'))
        const machine = machines[address.split('.')[0] ?? ''] ?? invented['vps-gamma']
        return machine ? Promise.resolve(JSON.stringify(reading(machine, now().getTime()))) : Promise.reject(new MachineError('invalid'))
      }
    },
    seed
  }
}

const hostKey = (address: string): Buffer => Buffer.from(`invented key of ${address}`)
