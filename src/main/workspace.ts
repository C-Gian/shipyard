import type { ConnectionsView, HealthView, HistoryView, ReleaseView, SignalView, SyncView } from '../shared/state'
import type { Project } from '../shared/model'
import type { TokenKind } from '../shared/state'
import type { DataStore } from './data/dataStore'
import type { MachineMonitor } from './machines/machineMonitor'

/** Where projects come from: invented ones, or the owner's. */
export interface Workspace {
  readonly store: DataStore
  readonly machines: MachineMonitor
  health(project: Project): HealthView
  history(project: Project): HistoryView | null
  release(project: Project): ReleaseView | null
  signals(): SignalView[] | null
  network(): 'online' | 'offline'
  checks(): { running: boolean; lastAt: string | null }
  connections(): ConnectionsView
  sync(): SyncView

  start(): void
  stop(): void
  runChecks(): Promise<void>
  synchronize(): Promise<void>
  saveToken(kind: TokenKind, token: string): Promise<void>
  removeToken(kind: TokenKind): Promise<void>
  chooseDataRepository(fullName: string): Promise<void>
}
