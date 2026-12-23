import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import { channels, type ShipyardApi, type WindowState } from '../shared/ipc'

// Only these functions reach the interface: never `ipcRenderer` itself.
const api: ShipyardApi = {
  getAppInfo: () => ipcRenderer.invoke(channels.appInfo),
  window: {
    act: (action) => ipcRenderer.invoke(channels.windowAction, action),
    getState: () => ipcRenderer.invoke(channels.windowGetState),
    onStateChange: (listener) => {
      const forward = (_event: IpcRendererEvent, state: WindowState): void => {
        listener(state)
      }
      ipcRenderer.on(channels.windowStateChanged, forward)
      return () => {
        ipcRenderer.off(channels.windowStateChanged, forward)
      }
    }
  }
}

contextBridge.exposeInMainWorld('shipyard', api)
