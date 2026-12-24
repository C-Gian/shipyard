import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Connections } from '../../src/main/connections'
import { HealthMonitor } from '../../src/main/health/healthMonitor'
import type { Fetch } from '../../src/main/net/http'
import { TokenVault } from '../../src/main/secrets'
import { schemaVersions, type HealthCheck, type Project } from '../../src/shared/model'

const github = 'https://github.example.com'
const site = 'https://moonbot.example.com/'
const other = 'https://pico.example.com/'

const project = (id: string, healthCheck: HealthCheck, status: Project['status'] = 'production'): Project => ({
  schemaVersion: schemaVersions.project,
  id,
  name: id,
  type: 'website',
  status,
  description: '',
  repository: null,
  links: { site: null, log: null },
  healthCheck,
  version: { source: 'manual', value: '' },
  notes: '',
  costs: [],
  machine: null
})
const direct = (id: string, url: string, status?: Project['status']): Project => project(id, { kind: 'http', url }, status)

let folder: string
let vault: TokenVault
let monitor: HealthMonitor
let projects: Project[]
/** What each address answers: a status, some JSON, or nothing at all. */
let answers: Map<string, number | object>
let asked: string[]
let clock: number
let online: boolean

const fetch: Fetch = (url) => {
  asked.push(url)
  const [address = ''] = url.split('?')
  const answer = answers.get(address)
  if (answer === undefined) return Promise.reject(new Error('No answer'))
  return Promise.resolve(typeof answer === 'number' ? new Response(null, { status: answer }) : new Response(JSON.stringify(answer)))
}
const newMonitor = (): HealthMonitor =>
  new HealthMonitor({
    folder,
    fetch,
    isOnline: () => online,
    addresses: { github, healthchecks: 'https://hc.example.com', uptimeRobot: 'https://ur.example.com' },
    uptimeRobotPaceMs: 0,
    connections: new Connections(vault, () => undefined),
    projects: () => projects,
    slowThresholdMs: () => 800,
    now: () => new Date(clock),
    onChange: () => undefined
  })
const kindOf = (index = 0): string => {
  const wanted = projects[index]
  return wanted ? monitor.health(wanted).kind : 'missing'
}

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'shipyard-health-'))
  vault = new TokenVault(folder, {
    isAsyncEncryptionAvailable: () => Promise.resolve(true),
    encryptStringAsync: (text) => Promise.resolve(Buffer.from(text)),
    decryptStringAsync: (data) => Promise.resolve({ result: data.toString() })
  })
  projects = [direct('moonbot', site)]
  answers = new Map<string, number | object>([[github, 200], [site, 200]])
  asked = []
  clock = Date.parse('2027-03-03T14:00:00Z')
  online = true
  monitor = newMonitor()
})
afterEach(() => {
  monitor.stop()
  rmSync(folder, { recursive: true })
})

describe('direct checks', () => {
  it('needs two failures in a row to say Down, and one answer to go back Online', async () => {
    expect(kindOf()).toBe('unknown')
    await monitor.run()
    expect(kindOf()).toBe('online')
    answers.set(site, 500)
    clock += 60_000
    const firstFailure = new Date(clock).toISOString()
    await monitor.run()
    expect(kindOf()).toBe('unknown')
    clock += 60_000
    await monitor.run()
    expect(monitor.health(direct('moonbot', site))).toMatchObject({ kind: 'down', downSince: firstFailure })
    answers.set(site, 204)
    await monitor.run()
    expect(kindOf()).toBe('online')
    answers.set(site, 404)
    await monitor.run()
    expect(kindOf()).toBe('unknown')
  })

  it('never checks paused and archived projects', async () => {
    projects = [direct('a', site, 'paused'), direct('b', other, 'archived')]
    await monitor.run()
    expect(asked).toEqual([])
    expect(kindOf()).toBe('none')
  })

  it('blames this PC, not the projects, when nothing answers', async () => {
    await monitor.run()
    const { lastAt } = monitor.checks()
    answers.clear()
    clock += 60_000
    await monitor.run()
    await monitor.run()
    expect(monitor.network).toBe('offline')
    expect(kindOf()).toBe('online')
    // Shows when the last real check was.
    expect(monitor.checks().lastAt).toBe(lastAt)
    answers.set(github, 200)
    await monitor.run()
    expect(monitor.network).toBe('online')
    expect(kindOf()).toBe('unknown')
  })

  it('does not even try when Windows says there is no network', async () => {
    online = false
    await monitor.run()
    expect(asked).toEqual([])
    expect(monitor.network).toBe('offline')
  })

  it('checks a new project at once', async () => {
    await monitor.run()
    projects = [...projects, direct('pico', other)]
    answers.set(other, 200)
    await monitor.catchUp()
    expect(kindOf(1)).toBe('online')
    asked = []
    await monitor.catchUp()
    expect(asked).toEqual([])
  })

  it('remembers the history, but not the health, after closing', async () => {
    await monitor.run()
    clock += 24 * 3_600_000
    monitor = newMonitor()
    expect(kindOf()).toBe('unknown')
    const points = monitor.history(direct('moonbot', site))?.points ?? []
    expect(points.filter((point) => point !== null)).toHaveLength(1)
    expect(points.at(-1)).toBeNull()
  })
})

describe('Healthchecks.io', () => {
  const checks = 'https://hc.example.com/api/v3/checks/'
  const signal = (status: string, last_ping: string | null = '2027-03-03T13:50:00+00:00') => ({
    checks: [{ name: 'Beacon', status, last_ping, unique_key: 'k1' }]
  })
  beforeEach(async () => {
    projects = [project('beacon', { kind: 'healthchecks', key: 'k1' })]
    await vault.save('healthchecks', 'invented-key')
  })

  it.each([
    ['up', 'online', false],
    ['grace', 'online', true],
    ['down', 'down', false],
    ['new', 'unknown', false],
    ['paused', 'unknown', false],
    ['something new', 'unknown', false]
  ])('shows "%s" as %s', async (status, kind, late) => {
    answers.set(checks, signal(status))
    await monitor.run()
    expect(monitor.health(project('beacon', { kind: 'healthchecks', key: 'k1' }))).toMatchObject({
      kind,
      late,
      lastSignalAt: '2027-03-03T13:50:00+00:00'
    })
  })

  it('stops saying Online when the service cannot be read', async () => {
    answers.set(checks, signal('up'))
    await monitor.run()
    answers.delete(checks)
    await monitor.run()
    expect(kindOf()).toBe('online')
    await monitor.run()
    expect(kindOf()).toBe('unknown')
    answers.set(checks, signal('up'))
    await monitor.run()
    expect(kindOf()).toBe('online')
    answers.set(checks, 401)
    await monitor.run()
    expect(kindOf()).toBe('unknown')
  })

  it('refuses a key that is not read-only', async () => {
    answers.set(checks, { checks: [{ name: 'Beacon', status: 'up', last_ping: null, ping_url: 'https://hc.example.com/x' }] })
    await monitor.run()
    expect(monitor.signals()).toBeNull()
    expect(kindOf()).toBe('unknown')
  })
})

describe('UptimeRobot', () => {
  const base = 'https://ur.example.com'
  beforeEach(async () => {
    await vault.save('uptimerobot', 'invented-key')
    answers.set(`${base}/monitors`, { nextLink: null, data: [{ id: 7, url: 'https://moonbot.example.com' }] })
    answers.set(`${base}/monitors/7/stats/uptime`, { uptime: 99.5 })
    answers.set(`${base}/monitors/7/stats/response-time`, { time_series: [{ timestamp: '2027-03-01T10:00:00Z', value: 240 }] })
    answers.set(`${base}/incidents`, {
      nextLink: null,
      data: [{ monitor: { id: 7 }, startedAt: '2027-03-03T12:00:00.000Z', resolvedAt: null }]
    })
  })

  it('gives the history, and the real start of an interruption', async () => {
    await monitor.watch()
    answers.set(site, 500)
    await monitor.run()
    await monitor.run()
    const moonbot = direct('moonbot', site)
    expect(monitor.health(moonbot).downSince).toBe('2027-03-03T12:00:00.000Z')
    expect(monitor.history(moonbot)).toMatchObject({ uptimePercent: 99.5, incidents: [{ minutes: null }] })
    expect(monitor.history(moonbot)?.points).toContain(240)
  })

  it('never sends the key where an answer tells it to', async () => {
    answers.set(`${base}/monitors`, { nextLink: 'https://elsewhere.example.net/?cursor=abc', data: [] })
    await monitor.watch()
    expect(asked.length).toBeGreaterThan(1)
    expect(asked.every((url) => url.startsWith(base))).toBe(true)
  })

  it('shows no percentage for a monitor that never saw anything', async () => {
    answers.set(`${base}/monitors/7/stats/response-time`, { time_series: [] })
    answers.set(`${base}/incidents`, { nextLink: null, data: [] })
    await monitor.watch()
    expect(monitor.history(direct('moonbot', site))?.uptimePercent).toBeNull()
  })
})
