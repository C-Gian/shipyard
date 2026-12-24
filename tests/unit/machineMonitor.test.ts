import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { MachineMonitor } from '../../src/main/machines/machineMonitor'
import { MachineVault } from '../../src/main/machines/machineVault'
import { fingerprint, MachineError, type MachineLink } from '../../src/main/machines/sshLink'
import { NoEncryptionError, type Encryption } from '../../src/main/secrets'
import type { MachineView } from '../../src/shared/machine'
import { goodReading } from './sshServer'

const address = 'vps.example.com'
const user = 'readings'
const key = Buffer.from('the key of the machine')
const minute = 60_000

const encryption = (available = true): Encryption => ({
  isAsyncEncryptionAvailable: () => Promise.resolve(available),
  encryptStringAsync: (text) => Promise.resolve(Buffer.from(Array.from(text).reverse().join(''))),
  decryptStringAsync: (data) => Promise.resolve({ result: Array.from(data.toString()).reverse().join('') })
})

let folder: string
let vault: MachineVault
let monitor: MachineMonitor
let clock: number
let online: boolean
let names: string[]
let reads: number
let answer: () => Promise<string>
/** Processor counters, moved on by the tests. */
let total: number
let idle: number

const link: MachineLink = {
  hostKey: () => Promise.resolve(key),
  read: () => {
    reads++
    return answer()
  }
}
const newMonitor = () =>
  new MachineMonitor({
    folder,
    vault,
    link,
    names: () => names,
    isOnline: () => online,
    now: () => new Date(clock),
    onChange: () => undefined
  })
const settle = () => new Promise((resolve) => setImmediate(resolve))
const view = (): MachineView => {
  const [first] = monitor.views()
  if (!first) throw new Error('No machine')
  return first
}
/** Lets time pass with the processor busy this much, then reads. */
async function after(ms: number, busyPercent: number): Promise<void> {
  clock += ms
  total += ms
  idle += ms * (1 - busyPercent / 100)
  await monitor.read('vps-alpha')
}
async function connect(): Promise<void> {
  await monitor.connect('vps-alpha', { address, port: 22, user })
  await monitor.askKey('vps-alpha')
  await monitor.trust('vps-alpha', fingerprint(key))
}

beforeEach(async () => {
  folder = mkdtempSync(join(tmpdir(), 'shipyard-machine-'))
  clock = Date.parse('2027-03-03T14:32:00Z')
  online = true
  names = ['vps-alpha', 'VPS Alpha']
  reads = 0
  total = 1_000_000
  idle = 900_000
  answer = () => Promise.resolve(JSON.stringify({ ...goodReading, cpu: { ...goodReading.cpu, total, idle } }))
  vault = new MachineVault(folder, encryption())
  await vault.open()
  monitor = newMonitor()
})
afterEach(() => {
  monitor.stop()
  rmSync(folder, { recursive: true })
})

describe('connecting a machine', () => {
  it('goes one step at a time, and reads nothing before the key is confirmed', async () => {
    expect(monitor.views()).toHaveLength(1)
    expect(view()).toMatchObject({ step: 'none', setup: null })
    await monitor.connect('vps-alpha', { address, port: 22, user })
    expect(view()).toMatchObject({ step: 'install', setup: { user } })
    expect(view().setup?.publicKey).toMatch(/^ssh-ed25519 \S+ shipyard-[0-9a-f]{6}$/)
    await monitor.askKey('vps-alpha')
    expect(view()).toMatchObject({ step: 'confirm', fingerprint: fingerprint(key) })
    await monitor.read('vps-alpha')
    expect(reads).toBe(0)

    await expect(monitor.trust('vps-alpha', fingerprint(Buffer.from('another')))).rejects.toThrow()
    expect(view().step).toBe('confirm')
    await monitor.trust('vps-alpha', fingerprint(key))
    expect(view()).toMatchObject({ step: 'connected', problem: null, processor: 20 })
    expect(reads).toBe(1)
  })

  it('never writes address, user or private key in clear, nor shows them', async () => {
    await connect()
    expect(readdirSync(folder).sort()).toEqual(['machine-history.json', 'machines.json'])
    const secrets = [address, user, 'OPENSSH PRIVATE KEY']
    for (const file of readdirSync(folder))
      for (const secret of secrets) {
        const text = readFileSync(join(folder, file), 'utf8')
        expect(text).not.toContain(secret)
        expect(text).not.toContain(Buffer.from(secret).toString('base64'))
      }
    const shown = JSON.stringify(monitor.views())
    expect(shown).not.toContain(address)
    expect(shown).not.toContain('PRIVATE KEY')
  })

  it('finds machine and key again the next time, and the same key serves every machine', async () => {
    await connect()
    const first = vault.publicKey
    vault = new MachineVault(folder, encryption())
    await vault.open()
    expect(vault.publicKey).toBe(first)
    monitor = newMonitor()
    expect(view().step).toBe('connected')
    expect(view().hours.at(-1)?.memory).toBe(50)
    await vault.save('vps-beta', { address, port: 22, user, hostKey: null })
    expect(vault.publicKey).toBe(first)
  })

  it('saves nothing when Windows cannot encrypt', async () => {
    vault = new MachineVault(folder, encryption(false))
    monitor = newMonitor()
    await expect(monitor.connect('vps-alpha', { address, port: 22, user })).rejects.toBeInstanceOf(NoEncryptionError)
    expect(existsSync(join(folder, 'machines.json'))).toBe(false)
    expect(view().step).toBe('none')
  })

  it('forgets everything about it', async () => {
    await connect()
    await monitor.forget('vps-alpha')
    expect(view()).toMatchObject({ step: 'none', reading: null })
    expect(view().hours.every(({ memory }) => memory === null)).toBe(true)
  })
})

describe('reading a machine', () => {
  beforeEach(connect)

  it('happens every 30 seconds on screen, and every 5 minutes otherwise', async () => {
    const pass = async (ms: number): Promise<number> => {
      const before = reads
      clock += ms
      monitor.catchUp()
      await settle()
      return reads - before
    }
    expect(await pass(30_000)).toBe(0)
    expect(await pass(4 * minute)).toBe(0)
    expect(await pass(30_000)).toBe(1)
    monitor.watch('vps-alpha')
    expect(await pass(30_000)).toBe(1)
    expect(await pass(30_000)).toBe(1)
    monitor.watch(null)
    expect(await pass(30_000)).toBe(0)
  })

  it('stays still without a network', async () => {
    online = false
    clock += 10 * minute
    monitor.catchUp()
    await settle()
    expect(reads).toBe(1)
    expect(view().problem).toBeNull()
  })

  it('keeps the last values when it fails, and says why', async () => {
    const { readAt } = view()
    for (const code of ['unreachable', 'refused'] as const) {
      answer = () => Promise.reject(new MachineError(code))
      await after(30_000, 10)
      expect(view()).toMatchObject({ step: 'connected', problem: code, readAt })
      expect(view().reading).not.toBeNull()
    }
    for (const text of ['', 'Welcome!', '{"version":1}', JSON.stringify({ ...goodReading, more: 1 })]) {
      answer = () => Promise.resolve(text)
      await after(30_000, 10)
      expect(view()).toMatchObject({ problem: 'invalid', readAt })
    }
  })

  it('stops for good when the machine shows another key, until the new one is confirmed', async () => {
    answer = () => Promise.reject(new MachineError('changed'))
    await after(30_000, 10)
    expect(view()).toMatchObject({ step: 'changed', alerts: [{ what: 'identity', level: 'red' }] })
    const before = reads
    await after(10 * minute, 10)
    expect(reads).toBe(before)

    answer = () => Promise.resolve(JSON.stringify(goodReading))
    await monitor.askKey('vps-alpha')
    expect(view().step).toBe('confirm')
    await monitor.trust('vps-alpha', fingerprint(key))
    expect(view()).toMatchObject({ step: 'connected', alerts: [] })
  })
})

describe('a busy processor', () => {
  beforeEach(connect)
  const busy = (): boolean => view().alerts.some(({ what, level }) => what === 'processor' && level === 'amber')

  it('is worth a warning only after 5 minutes over 90%', async () => {
    for (let half = 1; half <= 9; half++) {
      await after(30_000, 96)
      expect(busy()).toBe(false)
    }
    expect(view().processor).toBeCloseTo(96)
    await after(30_000, 96)
    expect(busy()).toBe(true)
    await after(30_000, 80)
    expect(busy()).toBe(false)
  })

  it('starts again after a short rest', async () => {
    for (let half = 0; half < 9; half++) await after(30_000, 96)
    await after(30_000, 50)
    await after(30_000, 96)
    expect(busy()).toBe(false)
  })

  it('is seen between two readings 5 minutes apart, not across a night asleep', async () => {
    await after(5 * minute, 95)
    expect(busy()).toBe(true)
    await after(8 * 60 * minute, 95)
    expect(busy()).toBe(false)
  })

  it('does not trust the counters of before a restart', async () => {
    total = 0
    idle = 0
    await after(30_000, 95)
    expect(view().processor).toBe(20)
    expect(busy()).toBe(false)
  })
})

describe('the last 24 hours', () => {
  beforeEach(connect)
  it('are averages of what was read, with holes when nobody was looking', async () => {
    const memory = (available: number) => () =>
      Promise.resolve(JSON.stringify({ ...goodReading, memory: { total: 1000, available } }))
    clock = Date.parse('2027-03-03T16:10:00Z')
    answer = memory(400)
    await monitor.read('vps-alpha')
    answer = memory(200)
    await monitor.read('vps-alpha')
    const { hours } = view()
    expect(hours).toHaveLength(24)
    expect(hours.slice(-3).map((hour) => hour.memory)).toEqual([50, null, 70])
    clock += 24 * 60 * minute
    expect(view().hours.every((hour) => hour.memory === null)).toBe(true)
  })

  it('do not turn an old reading into a warning', async () => {
    answer = () => Promise.resolve(JSON.stringify({ ...goodReading, memory: { total: 1000, available: 50 } }))
    await monitor.read('vps-alpha')
    expect(view().alerts).toEqual([{ what: 'memory', level: 'red' }])
    clock += 30 * minute
    expect(view().alerts).toEqual([])
  })
})
