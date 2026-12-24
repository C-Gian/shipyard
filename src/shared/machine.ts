import { z } from 'zod'
import { newId } from './model'

/** Where the machine warns. For memory it is what is still available, not what is "free". */
export const machineLimits = {
  diskUsed: { amber: 80, red: 90 },
  memoryAvailable: { amber: 15, red: 7 },
  /** Per cent, for all of the last five minutes. Never red: a busy processor breaks nothing. */
  processor: 90
} as const

/** Two names that are written almost the same are one machine. */
export const machineId = (name: string): string => newId(name, new Set())

/** It is saved with the project, on GitHub: something that looks like an address is refused. */
export const machineNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(60)
  .refine((name) => !/[@:/]|^\S+\.\S+$/.test(name))

/** A name or an IP address. Never sent anywhere but to the SSH connection itself. */
export const machineAddressSchema = z
  .string()
  .trim()
  .max(253)
  .regex(/^(?:[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?|[0-9A-Fa-f:.]*:[0-9A-Fa-f:.]*)$/)
export const machinePortSchema = z.int().min(1).max(65_535)
/** It ends up in a command run as administrator: only harmless characters. */
export const machineUserSchema = z.string().regex(/^[a-z][a-z0-9-]{0,30}$/).refine((name) => name !== 'root')
export const defaultMachineUser = 'shipyard'
/** The one the owner signs in with. Shipyard only writes it in the commands it shows: root is fine too. */
export const ownerUserSchema = z.string().regex(/^[A-Za-z_][A-Za-z0-9_.-]{0,31}$/)

/** The two guides, one step for each screen. Every step but `data` has a number. */
export const guideSteps = {
  install: ['data', 'login', 'sudo', 'command', 'result', 'fingerprint', 'finish'],
  uninstall: ['login', 'sudo', 'command', 'finish']
} as const
export type GuideStep = (typeof guideSteps)['install'][number]
export const machineGuideSchema = z
  .strictObject({ which: z.enum(['install', 'uninstall']), step: z.enum(guideSteps.install) })
  .refine(({ which, step }) => stepsOf(which).includes(step))
export type MachineGuide = z.infer<typeof machineGuideSchema>
export const stepsOf = (which: keyof typeof guideSteps): readonly GuideStep[] => guideSteps[which]

/** Every command of the guides. The interface shows them, the main process copies them. */
export const machineCommands = ['login', 'sudo', 'install', 'uninstall', 'exit', 'allowed'] as const
export type MachineCommand = (typeof machineCommands)[number]

/** What the commands are made of. */
export interface MachineSetup {
  address: string
  port: number
  user: string
  publicKey: string
  /** Null for a machine connected before the guide asked for it. */
  owner: string | null
}

const kilobytes = z.number().int().min(0).max(1e13)
const counter = z.number().min(0).max(1e18)

/** The answer of the script on the machine. Anything else is refused. */
export const machineReadingSchema = z.strictObject({
  version: z.literal(1),
  cpu: z.strictObject({
    /** Since it was turned on: the difference between two readings is the real average. */
    total: counter,
    idle: counter,
    /** Per cent, over one second. */
    now: z.number().min(0).max(100),
    cores: z.number().int().min(1).max(4096)
  }),
  memory: z.strictObject({ total: kilobytes.min(1), available: kilobytes }),
  disk: z.strictObject({ total: kilobytes.min(1), used: kilobytes, available: kilobytes }),
  load: z.tuple([z.number().min(0), z.number().min(0), z.number().min(0)]),
  /** Seconds. */
  uptime: z.number().min(0).max(1e10),
  restart: z.boolean()
})
export type MachineReading = z.infer<typeof machineReadingSchema>

export const memoryUsedPercent = ({ memory }: MachineReading): number =>
  100 - Math.min(100, (100 * memory.available) / memory.total)
/** As `df` counts it: the part kept for the system is not free. */
export const diskUsedPercent = ({ disk }: MachineReading): number =>
  (100 * disk.used) / Math.max(1, disk.used + disk.available)

export interface MachineAlert {
  /** `identity`: the machine shows another key, so nothing is read any more. */
  what: 'identity' | 'memory' | 'disk' | 'processor'
  level: 'amber' | 'red'
}

/** The worst first. */
export function machineAlerts(reading: MachineReading, busyForFiveMinutes: boolean): MachineAlert[] {
  const alerts: MachineAlert[] = []
  const available = 100 - memoryUsedPercent(reading)
  const used = diskUsedPercent(reading)
  const { memoryAvailable, diskUsed } = machineLimits
  if (available < memoryAvailable.amber) alerts.push({ what: 'memory', level: available < memoryAvailable.red ? 'red' : 'amber' })
  if (used >= diskUsed.amber) alerts.push({ what: 'disk', level: used >= diskUsed.red ? 'red' : 'amber' })
  if (busyForFiveMinutes) alerts.push({ what: 'processor', level: 'amber' })
  return alerts.sort((a, b) => Number(b.level === 'red') - Number(a.level === 'red'))
}

/** Averages of one hour, in per cent. Null when nobody was reading. */
export interface MachineHour {
  start: string
  memory: number | null
  disk: number | null
  processor: number | null
}
export const machineHours = 24

export interface MachineView {
  id: string
  name: string
  /**
   * `none`: nothing is known on this PC. `connecting`: its key is not confirmed yet.
   * `changed`: its key is another one, nothing is read.
   */
  step: 'none' | 'connecting' | 'connected' | 'changed'
  /** The guide on screen, and where it was left. */
  guide: MachineGuide | null
  /** Only while a command has to be shown: address and user stay in the main process otherwise. */
  setup: MachineSetup | null
  /** The key the machine showed, waiting for the owner, or the one already confirmed. */
  fingerprint: string | null
  /** The owner said that the key was not the right one. */
  rejected: boolean
  busy: boolean
  /**
   * The last attempt failed. It says nothing about the projects.
   * After `refused` nothing is tried again until the owner asks.
   */
  problem: 'unreachable' | 'refused' | 'invalid' | null
  reading: MachineReading | null
  readAt: string | null
  /** Average since the reading before. */
  processor: number | null
  alerts: MachineAlert[]
  hours: MachineHour[]
}
