import { app, session, shell } from 'electron'
import { devContentSecurityPolicy } from './csp'
import { externalUrl } from './urls'

/** Rules for every page the app could ever open. Call before creating windows. */
export function protectWebContents(isOwnUrl: (url: string) => boolean): void {
  app.on('web-contents-created', (_event, contents) => {
    // Links never open inside the app: http and https go to the browser, the rest nowhere.
    contents.setWindowOpenHandler(({ url }) => {
      const external = externalUrl(url)
      if (external !== null) void shell.openExternal(external)
      return { action: 'deny' }
    })
    contents.on('will-navigate', (event) => {
      if (isOwnUrl(event.url)) return
      event.preventDefault()
      const external = externalUrl(event.url)
      if (external !== null) void shell.openExternal(external)
    })
    contents.on('will-attach-webview', (event) => {
      event.preventDefault()
    })
  })
}

/** Electron grants every permission by default. Shipyard needs none. */
export function protectSession(devServerUrl: string | undefined): void {
  const { defaultSession } = session
  defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => {
    callback(false)
  })
  defaultSession.setPermissionCheckHandler(() => false)
  defaultSession.setDevicePermissionHandler(() => false)

  if (devServerUrl === undefined) return
  const policy = devContentSecurityPolicy(devServerUrl)
  defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: { ...details.responseHeaders, 'Content-Security-Policy': [policy] }
    })
  })
}
