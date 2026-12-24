import {
  defaultSettings,
  emptyBilling,
  newId,
  schemaVersions,
  type Billing,
  type Cost,
  type HealthCheck,
  type Project,
  type ProjectStatus,
  type ProjectType,
  type SharedSettings
} from '../../shared/model'
import { addDays, localDate } from '../../shared/plainDate'
import { historyPoints, noHealth, type HealthView, type HistoryPoint, type HistoryView } from '../../shared/state'

export const demoScenarios = ['down', 'good', 'slow', 'offline', 'loading', 'empty'] as const
export type DemoScenario = (typeof demoScenarios)[number]

interface Invented {
  name: string
  type: ProjectType
  status: ProjectStatus
  /** On the machine that was slow for a day. */
  shared?: true
  machine?: string
  ms?: number
  version?: string
  /** Days since the last release. */
  released?: number
  notes?: string
  description?: string
  /** Cents, days until the next renewal, and how it is paid. */
  costs?: [name: string, cents: number, days: number, frequency?: 'yearly', paid?: 'separately'][]
}

// Every name, address and number here is invented. They come from the design.
const invented: Invented[] = [
  {
    name: 'Moonbot',
    type: 'bot',
    status: 'production',
    machine: 'vps-beta',
    costs: [['VPS', 599, 5]],
    ms: 190,
    version: '0.9.12',
    released: 10,
    notes:
      '## If it stops answering\n1. Check that **vps-beta** is running in the server panel\n2. Restart it: `restart moonbot`\n3. Look for `rate limit` in the log. If it’s there, wait ten minutes'
  },
  {
    name: 'Nimbus',
    type: 'website',
    status: 'production',
    shared: true,
    costs: [['VPS', 999, 11]],
    ms: 142,
    version: '3.2.0',
    released: 5,
    notes:
      '## How I use it\n- Publish from `main`, never from `draft`\n- Images go in `/media`, 2 MB at most\n- If it goes down: `restart nimbus`'
  },
  { name: 'Papertrail', type: 'mobile-app', status: 'production', shared: true, costs: [['Domain', 1190, 60, 'yearly']], ms: 231, version: '1.8.4', released: 29 },
  { name: 'Fathom', type: 'other', status: 'production', shared: true, costs: [['Database', 400, 25, undefined, 'separately']], ms: 88, version: '1.1.3', released: 53 },
  { name: 'Kelp', type: 'background-app', status: 'production', version: '2.1.0', released: 20 },
  { name: 'Tidepool', type: 'website', status: 'testing', machine: 'vps-beta', ms: 208, version: '0.4.0', released: 2 },
  { name: 'Marrow Reading Tracker', type: 'mobile-app', status: 'testing', shared: true, ms: 176, version: '0.7.1', released: 7 },
  { name: 'Quayside', type: 'website', status: 'production', machine: 'vps-beta', ms: 164, version: '2.0.5', released: 48 },
  { name: 'Lanternfish Weather Station Companion', type: 'desktop-app', status: 'in-progress' },
  { name: 'Orbit', type: 'mobile-app', status: 'in-progress' },
  { name: 'Halyard', type: 'desktop-app', status: 'planned' },
  { name: 'Pico', type: 'bot', status: 'planned' },
  { name: 'Driftwood', type: 'website', status: 'paused', version: '0.3.0', released: 57 },
  { name: 'Sandbar', type: 'website', status: 'archived', version: '1.4.2', released: 59 },
  // Not in the design: a bot without a web address, watched by Healthchecks.io.
  { name: 'Beacon', type: 'bot', status: 'production', machine: 'vps-gamma', version: '1.0.2', released: 90, description: 'Sends a signal every five minutes. It has no web address.' }
]

const beaconCheck: HealthCheck = { kind: 'healthchecks', key: 'demo-beacon-check' }

export interface DemoData {
  projects: Project[]
  billing: Billing
  settings: SharedSettings
  health: Map<string, HealthView>
  history: Map<string, HistoryView>
  releases: Map<string, string>
}

/** The same numbers every time, so that tests and screenshots do not change. */
export function repeatable(seed: number): () => number {
  let state = seed
  return () => (state = (state * 1_664_525 + 1_013_904_223) >>> 0) / 4_294_967_296
}

/** Response times of the design's prototype, project by project. */
function inventedSeries(index: number, { name, ms = 0, shared }: Invented): HistoryPoint[] {
  const random = repeatable(index * 7919 + 13)
  let drift = 0
  const points = Array.from({ length: historyPoints }, (_, k): HistoryPoint => {
    drift = drift * 0.82 + (random() - 0.5) * 0.17
    let value = ms * (1 + drift + (random() - 0.5) * 0.1)
    if (random() > 0.985) value *= 1.5 + random() * 0.7
    if (shared && k > 70 && k < 75) value *= 2.1
    return Math.round(value)
  })
  points[historyPoints - 1] = ms
  if (name === 'Moonbot') points[46] = points[47] = 'down'
  if (name === 'Tidepool') points[31] = 'down'
  return points
}

const minute = 60_000
const hour = 60 * minute

export function demoData(scenario: DemoScenario, now: Date): DemoData {
  const today = localDate(now)
  const ago = (ms: number): string => new Date(now.getTime() - ms).toISOString()
  const health = new Map<string, HealthView>()
  const history = new Map<string, HistoryView>()
  const releases = new Map<string, string>()

  const projects = (scenario === 'empty' ? [] : invented).map((item, index): Project => {
    const id = newId(item.name, new Set())
    const signal = item.name === 'Beacon'
    const watched = item.ms !== undefined
    const site = `https://${id}.example.com/`
    if (item.released !== undefined) releases.set(id, ago(item.released * 24 * hour))

    if (signal)
      health.set(id, { ...noHealth, kind: 'online', lastSignalAt: ago(4 * minute) })
    if (watched) {
      const points = inventedSeries(index, item)
      const view: HealthView = { ...noHealth, kind: 'online', ms: item.ms ?? null, usualMs: item.ms ?? null }
      const incidents: HistoryView['incidents'] = []
      points.forEach((point, k) => {
        if (point !== 'down' || points[k - 1] === 'down') return
        const start = new Date(now.getTime() - Math.round((historyPoints - 1 - k) / 4) * 24 * hour)
        start.setHours(3, 12, 0, 0)
        incidents.unshift({ start: start.toISOString(), minutes: (points[k + 1] === 'down' ? 9 : 6) * 60 })
      })
      if (scenario === 'down' && item.name === 'Moonbot') {
        view.kind = 'down'
        view.downSince = ago(23 * minute)
        points[historyPoints - 1] = 'down'
        incidents.unshift({ start: view.downSince, minutes: null })
      }
      if (scenario === 'slow' && item.name === 'Papertrail') {
        view.kind = 'slow'
        view.ms = 1240
        points.splice(-4, 4, 1196, 1271, 1183, 1240)
      }
      if (scenario === 'slow' && item.name === 'Quayside') {
        view.kind = 'unknown'
        points.splice(-2, 2, null, null)
      }
      const up = points.filter((point) => point !== 'down').length
      health.set(id, view)
      history.set(id, { points, uptimePercent: (100 * up) / historyPoints, incidents })
    }

    const costs = (item.costs ?? []).map(
      ([name, costCents, days, frequency, paid]): Cost => ({
        id: newId(name, new Set()),
        name,
        costCents,
        frequency: frequency ?? 'monthly',
        date: addDays(today, days),
        paidFromCredit: paid === undefined
      })
    )
    return {
      schemaVersion: schemaVersions.project,
      id,
      name: item.name,
      type: item.type,
      status: item.status,
      description: item.description ?? '',
      repository: `example/${id}`,
      links: {
        site: watched && item.type !== 'bot' ? site : null,
        log: watched && item.type === 'bot' ? `${site}log` : null
      },
      healthCheck: signal ? beaconCheck : watched ? { kind: 'http', url: site } : { kind: 'none' },
      version: { source: 'manual', value: item.version ?? '' },
      notes: item.notes ?? '',
      costs,
      machine: item.machine ?? (item.shared ? 'vps-alpha' : null)
    }
  })

  const enough = !['down', 'slow'].includes(scenario)

  return {
    projects,
    billing: scenario === 'empty' ? emptyBilling : { ...emptyBilling, balance: { cents: enough ? 6000 : 978, date: today } },
    settings: defaultSettings,
    health,
    history,
    releases
  }
}
