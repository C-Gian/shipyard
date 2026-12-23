import type { ConnectionsView, HealthView, HistoryView, ReleaseView, RepositoryView, SignalView, SyncView } from '../shared/state'
import type { Project } from '../shared/model'
import type { TokenKind } from '../shared/state'
import type { DataStore } from './data/dataStore'

/** Where projects come from: invented ones, or the owner's. */
export interface Workspace {
  readonly store: DataStore
  health(project: Project): HealthView
  history(project: Project): HistoryView | null
  release(project: Project): ReleaseView | null
  repositories(): RepositoryView[] | null
  newRepositories(): string[]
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
