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
  switches: [[], { option: true }],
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

export { expect } from '@playwright/test'
