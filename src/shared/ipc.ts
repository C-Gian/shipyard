// Names and types shared by main, preload and interface.
// No runtime dependencies here: the sandboxed preload cannot load packages.

export const channels = {
  appInfo: 'app:info',
  windowAction: 'window:action',
  windowGetState: 'window:get-state',
  windowStateChanged: 'window:state-changed'
} as const

export const windowActions = ['minimize', 'toggle-maximize', 'close'] as const
export type WindowAction = (typeof windowActions)[number]

export interface WindowState {
  maximized: boolean
  fullScreen: boolean
}

export interface AppInfo {
  version: string
}

/** Everything the interface can ask the main process: exposed as `window.shipyard`. */
export interface ShipyardApi {
  getAppInfo(): Promise<AppInfo>
  window: {
    act(action: WindowAction): Promise<void>
    getState(): Promise<WindowState>
    /** Returns the function that stops listening. */
    onStateChange(listener: (state: WindowState) => void): () => void
  }
}
