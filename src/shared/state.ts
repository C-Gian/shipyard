/** What the main process tells the interface. The interface only shows it. */
export interface AppState {
  version: string
  window: WindowState
  updates: UpdateState
}

export interface WindowState {
  maximized: boolean
  fullScreen: boolean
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
