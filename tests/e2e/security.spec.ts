import type { ElectronApplication } from '@playwright/test'
import { expect, test } from './launch'

interface LinkRecorder {
  openedLinks?: string[]
}

/** Replaces the real browser with a list, so tests open nothing. */
const recordLinks = (app: ElectronApplication) =>
  app.evaluate(({ shell }) => {
    const links: string[] = []
    ;(globalThis as LinkRecorder).openedLinks = links
    shell.openExternal = (url) => {
      links.push(url)
      return Promise.resolve()
    }
  })
const openedLinks = (app: ElectronApplication) => app.evaluate(() => (globalThis as LinkRecorder).openedLinks)

test('the page has no access to Node or Electron', async ({ app, page }) => {
  const reachable = await page.evaluate(() =>
    ['require', 'process', 'module', 'Buffer', 'ipcRenderer', 'electron'].filter((name) => name in window)
  )
  expect(reachable).toEqual([])
  expect(await page.evaluate(() => Object.keys(window.shipyard).sort())).toEqual(['getState', 'onState', 'run'])

  const preferences = await app.evaluate(({ BrowserWindow }) => {
    const contents = BrowserWindow.getAllWindows()[0]?.webContents as unknown as {
      getLastWebPreferences(): Record<string, unknown>
    }
    const { contextIsolation, sandbox, nodeIntegration, webSecurity } = contents.getLastWebPreferences()
    return { contextIsolation, sandbox, nodeIntegration, webSecurity }
  })
  expect(preferences).toEqual({
    contextIsolation: true,
    sandbox: true,
    nodeIntegration: false,
    webSecurity: true
  })
})

test('the security policy blocks inline code, eval and the network', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const blocked: string[] = []
    document.addEventListener('securitypolicyviolation', (event) => {
      blocked.push(event.effectiveDirective)
    })
    const script = document.createElement('script')
    script.textContent = 'window.inlineRan = true'
    document.head.append(script)
    const network = await fetch('https://project.example.com').then(
      () => 'allowed',
      () => 'blocked'
    )
    await new Promise((resolve) => setTimeout(resolve, 100))
    return { blocked, inlineRan: 'inlineRan' in window, network }
  })
  expect(result.inlineRan).toBe(false)
  expect(result.network).toBe('blocked')
  expect(result.blocked).toContain('script-src-elem')
  expect(result.blocked).toContain('connect-src')
})

test('links open in the browser, and only http and https', async ({ app, page }) => {
  await recordLinks(app)
  await page.evaluate(() => {
    window.open('https://project.example.com/a')
    window.open('file:///C:/Windows/notepad.exe')
    window.open('ms-settings:privacy')
  })
  await page.evaluate(() => {
    location.href = 'https://project.example.com/b'
  })
  await expect
    .poll(() => openedLinks(app))
    .toEqual(['https://project.example.com/a', 'https://project.example.com/b'])
  const address = await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.webContents.getURL()
  )
  expect(address).toBe('app://shipyard/index.html')
  expect(app.windows()).toHaveLength(1)
})

test('invalid messages and permissions are refused', async ({ page }) => {
  const refused = await page.evaluate(() =>
    window.shipyard.run({ type: 'explode' } as never).then(
      () => 'accepted',
      (error: unknown) => String(error)
    )
  )
  expect(refused).toContain('invalid arguments')
  expect(await page.evaluate(() => Notification.requestPermission())).toBe('denied')
})
