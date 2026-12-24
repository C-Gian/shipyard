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
   * `none`: not connected on this PC. `install`: the command has to be run on the machine.
   * `confirm`: is this really its key? `changed`: its key is another one, nothing is read.
   */
  step: 'none' | 'install' | 'confirm' | 'connected' | 'changed'
  /** What the commands need. The address never comes back to the interface. */
  setup: { user: string; publicKey: string } | null
  /** The key the machine showed, waiting for the owner. */
  fingerprint: string | null
  busy: boolean
  /** The last attempt failed. It says nothing about the projects. */
  problem: 'unreachable' | 'refused' | 'invalid' | null
  reading: MachineReading | null
  readAt: string | null
  /** Average since the reading before. */
  processor: number | null
  alerts: MachineAlert[]
  hours: MachineHour[]
}
