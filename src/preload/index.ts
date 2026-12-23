import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import { channels, type ShipyardApi } from '../shared/ipc'
import type { AppState } from '../shared/state'

// Only these functions reach the interface: never `ipcRenderer` itself.
const api: ShipyardApi = {
  getState: () => ipcRenderer.invoke(channels.getState),
  onState: (listener) => {
    const forward = (_event: IpcRendererEvent, state: AppState): void => {
      listener(state)
    }
    ipcRenderer.on(channels.stateChanged, forward)
    return () => {
      ipcRenderer.off(channels.stateChanged, forward)
    }
  },
  run: (command) => ipcRenderer.invoke(channels.command, command)
}

contextBridge.exposeInMainWorld('shipyard', api)
