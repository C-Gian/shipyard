import { isMonitored, type Project } from '../shared/model'
import { noHealth, noToken, type ConnectionsView, type HealthView, type SyncView } from '../shared/state'
import { DataStore } from './data/dataStore'
import type { Workspace } from './workspace'

/** The owner's projects. Milestone 4 connects them to GitHub. */
export class RealWorkspace implements Workspace {
  readonly store: DataStore

  constructor(onChange: () => void) {
    this.store = new DataStore([], onChange)
  }

  health(project: Project): HealthView {
    return isMonitored(project) ? { ...noHealth, kind: 'unknown' } : noHealth
  }
  history(): null {
    return null
  }
  release(): null {
    return null
  }
  repositories(): null {
    return null
  }
  newRepositories(): string[] {
    return []
  }
  signals(): null {
    return null
  }
  network(): 'online' {
    return 'online'
  }
  checks(): { running: boolean; lastAt: null } {
    return { running: false, lastAt: null }
  }
  connections(): ConnectionsView {
    return {
      encryption: true,
      tokens: { github: noToken, data: noToken, healthchecks: noToken, uptimerobot: noToken },
      dataRepository: null,
      dataProblem: null
    }
  }
  sync(): SyncView {
    return { state: 'off', lastAt: null, pending: 0, conflicts: [], broken: this.store.read().broken }
  }
  start(): void {
    // Milestone 4.
  }
  stop(): void {
    // Milestone 4.
  }
  runChecks(): Promise<void> {
    return Promise.resolve()
  }
  synchronize(): Promise<void> {
    return Promise.resolve()
  }
  saveToken(): Promise<void> {
    return Promise.resolve()
  }
  removeToken(): Promise<void> {
    return Promise.resolve()
  }
  chooseDataRepository(): Promise<void> {
    return Promise.resolve()
  }
}
