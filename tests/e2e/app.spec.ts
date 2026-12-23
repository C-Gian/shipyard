import type { ElectronApplication } from '@playwright/test'
import { expect, openSettings, test } from './launch'

const windowInfo = (app: ElectronApplication) =>
  app.evaluate(({ BrowserWindow, screen }) => {
    const window = BrowserWindow.getAllWindows()[0]
    if (!window) throw new Error('No window')
    return {
      bounds: window.getBounds(),
      minimum: window.getMinimumSize(),
      workArea: screen.getPrimaryDisplay().workArea,
      maximized: window.isMaximized(),
      fullScreen: window.isFullScreen()
    }
  })

test('opens centred at the size in the specification', async ({ app, page }) => {
  await expect(page).toHaveURL('app://shipyard/index.html')
  const { bounds, minimum, workArea } = await windowInfo(app)
  expect(minimum).toEqual([800, 560])
  // Windows makes a frameless window up to 3 px larger at 125% and 150%.
  const near = (actual: number, expected: number) => {
    expect(Math.abs(actual - expected)).toBeLessThanOrEqual(3)
  }
  near(bounds.width, Math.max(800, workArea.width * 0.52))
  near(bounds.height, Math.max(560, workArea.height * 0.56))
  near(bounds.x, Math.max(workArea.x, workArea.x + (workArea.width - bounds.width) / 2))
  near(bounds.y, Math.max(workArea.y, workArea.y + (workArea.height - bounds.height) / 2))
})

test('shows the version', async ({ page }) => {
  await openSettings(page, 'Updates')
  await expect(page.getByText(/^Version \d+\.\d+\.\d+$/).first()).toBeVisible()
})

/** Playwright's own keyboard skips the main process, where F11 is handled. */
const pressF11 = (app: ElectronApplication) =>
  app.evaluate(({ BrowserWindow }) => {
    const contents = BrowserWindow.getAllWindows()[0]?.webContents
    contents?.sendInputEvent({ type: 'keyDown', keyCode: 'F11' })
    contents?.sendInputEvent({ type: 'keyUp', keyCode: 'F11' })
  })

test('F11 toggles full screen', async ({ app, page }) => {
  await expect(page.getByRole('button', { name: 'Maximize' })).toBeVisible()
  await pressF11(app)
  await expect.poll(async () => (await windowInfo(app)).fullScreen).toBe(true)
  await expect(page.getByRole('button', { name: 'Restore' })).toBeVisible()
  await pressF11(app)
  await expect.poll(async () => (await windowInfo(app)).fullScreen).toBe(false)
})

test('the window buttons work, and closing the window quits', async ({ app, page }) => {
  await page.getByRole('button', { name: 'Maximize' }).click()
  await expect.poll(async () => (await windowInfo(app)).maximized).toBe(true)
  await page.getByRole('button', { name: 'Restore' }).click()
  await expect.poll(async () => (await windowInfo(app)).maximized).toBe(false)

  const closed = app.waitForEvent('close')
  await page.getByRole('button', { name: 'Close' }).click()
  await closed
})
