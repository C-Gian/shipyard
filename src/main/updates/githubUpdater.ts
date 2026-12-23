import electronUpdater from 'electron-updater'
import type { Updater } from './updateService'

/** Updates from the public GitHub Releases of this repository. No token. */
export function githubUpdater(): Updater {
  const { autoUpdater, CancellationToken } = electronUpdater
  autoUpdater.logger = null
  autoUpdater.autoDownload = false
  // Nothing is installed without a click on "Restart to update".
  autoUpdater.autoInstallOnAppQuit = false

  return {
    async check() {
      const result = await autoUpdater.checkForUpdates()
      if (!result?.isUpdateAvailable) return null
      const { version, files } = result.updateInfo
      return { version, bytes: files[0]?.size ?? 0 }
    },
    async download(onPercent, signal) {
      const token = new CancellationToken()
      const cancel = (): void => {
        token.cancel()
      }
      const progress = ({ percent }: { percent: number }): void => {
        onPercent(percent)
      }
      signal.addEventListener('abort', cancel, { once: true })
      autoUpdater.on('download-progress', progress)
      try {
        await autoUpdater.downloadUpdate(token)
      } finally {
        signal.removeEventListener('abort', cancel)
        autoUpdater.off('download-progress', progress)
      }
    },
    restart() {
      // Silent, and Shipyard opens again when it is done.
      autoUpdater.quitAndInstall(true, true)
    }
  }
}
