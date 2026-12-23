import type { ShipyardApi } from './ipc'

declare global {
  interface Window {
    readonly shipyard: ShipyardApi
  }
}
