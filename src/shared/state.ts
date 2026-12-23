import type { CreditView } from './credit'
import type { Billing, Project, Server, SharedSettings } from './model'
import type { HealthKind } from './serverHealth'

/** What the main process tells the interface. The interface only shows it. */
export interface AppState {
  version: string
  window: WindowState
  updates: UpdateState
  /** `setup`: first run, nothing connected yet. */
  mode: 'setup' | 'demo' | 'real'
  preferences: PreferencesView
  /** To add to this PC's clock. Zero, except in tests. */
  clockOffsetMs: number
  projects: ProjectView[]
  servers: Server[]
  billing: Billing
  settings: SharedSettings
  credit: CreditView
  /** Null until they have been read from GitHub. */
  repositories: RepositoryView[] | null
  /** Repositories that appeared since the last look, neither added nor ignored. */
  newRepositories: string[]
  /** Checks found on Healthchecks.io. Null when it is not connected. */
  signals: SignalView[] | null
  network: 'online' | 'offline'
  checks: { running: boolean; lastAt: string | null }
  connections: ConnectionsView
  sync: SyncView
}

export interface WindowState {
  maximized: boolean
  fullScreen: boolean
}

export interface PreferencesView {
  language: 'en' | 'it'
  startWithWindows: boolean
  lastProjectId: string | null
}

export type UpdateState =
  /** Never checked since the app was opened. */
  | { step: 'idle' }
  | { step: 'checking' }
  | { step: 'current'; checkedAt: string }
  | { step: 'available'; version: string; bytes: number }
  | { step: 'downloading'; version: string; bytes: number; percent: number }
  | { step: 'ready'; version: string }
  | { step: 'failed'; during: 'check' | 'download' }

export interface ProjectView extends Project {
  health: HealthView
  history: HistoryView | null
  release: ReleaseView | null
}

export interface HealthView {
  kind: HealthKind
  /** Last response time. Null for checks that do not measure it. */
  ms: number | null
  /** What it normally takes, when there is enough data to say it. */
  usualMs: number | null
  /** When it went down. */
  downSince: string | null
  /** Last signal received by Healthchecks.io. */
  lastSignalAt: string | null
  /** Healthchecks.io: the signal is late, but still within its grace time. */
  late: boolean
}

export const noHealth: HealthView = {
  kind: 'none',
  ms: null,
  usualMs: null,
  downSince: null,
  lastSignalAt: null,
  late: false
}

/** A response time in ms, `down`, or null when nobody was looking. */
export type HistoryPoint = number | 'down' | null

export const historyDays = 30
export const historyPoints = historyDays * 4

export interface HistoryView {
  /** 30 days, four points a day, the last one is now. */
  points: HistoryPoint[]
  /** Only from a monitor that never sleeps: Shipyard alone cannot know it. */
  uptimePercent: number | null
  incidents: { start: string; minutes: number | null }[]
}

export interface ReleaseView {
  version: string
  publishedAt: string | null
}

export interface RepositoryView {
  fullName: string
  updatedAt: string | null
}

export interface SignalView {
  /** Read-only key of the check. */
  key: string
  name: string
}

export const tokenKinds = ['github', 'data', 'healthchecks', 'uptimerobot'] as const
export type TokenKind = (typeof tokenKinds)[number]

export interface TokenView {
  /** The last four characters. The whole token never reaches the interface. */
  lastFour: string | null
  status: 'missing' | 'checking' | 'connected' | 'rejected' | 'unreachable'
  expiresAt: string | null
}

export const noToken: TokenView = { lastFour: null, status: 'missing', expiresAt: null }

export interface ConnectionsView {
  /** False when Windows cannot encrypt: tokens are then refused. */
  encryption: boolean
  tokens: Record<TokenKind, TokenView>
  dataRepository: string | null
  dataProblem: 'not-found' | 'public' | 'read-only' | null
}

export interface ConflictView {
  path: string
  /** Null when deleted on that side. */
  mine: string | null
  theirs: string | null
}

export interface SyncView {
  state: 'off' | 'syncing' | 'synced' | 'offline' | 'failed'
  lastAt: string | null
  /** Changes made here and not sent yet. */
  pending: number
  conflicts: ConflictView[]
  broken: { path: string; reason: 'invalid' | 'newer' }[]
}
