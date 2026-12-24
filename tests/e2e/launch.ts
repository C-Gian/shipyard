import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron, test as base, type ElectronApplication, type Page } from '@playwright/test'

interface Fixtures {
  /** Extra switches: see src/main/launchOptions.ts. */
  switches: string[]
  app: ElectronApplication
  page: Page
}

/** Starts the built app with its own empty profile, so tests never touch the real one. */
export const test = base.extend<Fixtures>({
  // The day of the design, so that dates and pictures never change.
  switches: [['--demo=good', '--now=2027-03-03T14:32:00'], { option: true }],
  app: async ({ switches }, use) => {
    const profile = await mkdtemp(join(tmpdir(), 'shipyard-e2e-'))
    const app = await _electron.launch({ args: ['.', `--user-data-dir=${profile}`, ...switches] })
    await use(app)
    await app.close().catch(() => undefined)
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  },
  page: async ({ app }, use) => {
    const page = await app.firstWindow()
    await page.getByRole('heading', { level: 1 }).waitFor()
    await use(page)
  }
})

/** Lays the page out at an exact size, larger than the screen if needed. One pixel is one pixel. */
export async function setSize(page: Page, width: number, height: number): Promise<void> {
  const session = await page.context().newCDPSession(page)
  await session.send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: false
  })
}

/** Settings, on one of its sections. */
export async function openSettings(page: Page, section: string): Promise<void> {
  await page.keyboard.press('Control+3')
  await page.getByRole('complementary').getByRole('button', { name: section }).click()
}

export { expect } from '@playwright/test'
