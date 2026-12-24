import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron, test as base, type ElectronApplication, type Page } from '@playwright/test'
import { dataToken, FakeServices, githubToken } from './fakeServices'
import { expect } from './launch'

interface Pc {
  app: ElectronApplication
  page: Page
  profile: string
  close: () => Promise<void>
}

/** A PC with its own profile, talking to services that only exist in this test. */
export const test = base.extend<{ services: FakeServices; pc: (profile?: string) => Promise<Pc> }>({
  // Playwright wants the first argument written like this.
  // eslint-disable-next-line no-empty-pattern
  services: async ({}, use) => {
    const services = new FakeServices()
    await services.start()
    await use(services)
    await services.stop()
  },
  pc: async ({ services }, use) => {
    const profiles: string[] = []
    const open: ElectronApplication[] = []
    await use(async (existing) => {
      const profile = existing ?? (await mkdtemp(join(tmpdir(), 'shipyard-e2e-')))
      profiles.push(profile)
      const app = await _electron.launch({ args: ['.', `--user-data-dir=${profile}`, `--services=${services.address}`] })
      open.push(app)
      const page = await app.firstWindow()
      await page.getByRole('heading', { level: 1 }).waitFor()
      return { app, page, profile, close: () => app.close() }
    })
    for (const app of open) await app.close().catch(() => undefined)
    for (const profile of new Set(profiles)) await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  }
})

export const title = (page: Page) => page.getByRole('main').getByRole('heading', { level: 1 })

/** The three steps of the first run. */
export async function connect(page: Page): Promise<void> {
  await page.getByRole('textbox', { name: 'GitHub token for the data repository' }).fill(dataToken)
  await page.getByRole('button', { name: 'Connect', exact: true }).click()
  await page.getByRole('textbox', { name: 'Repository, as owner/name' }).fill('example/fleet-data')
  await page.getByRole('button', { name: 'Connect', exact: true }).click()
  await page.getByRole('button', { name: 'Next' }).click()
  await page.getByRole('textbox', { name: 'GitHub token, read access only' }).fill(githubToken)
  await page.getByRole('button', { name: 'Connect', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Set your credit' })).toBeVisible()
}
/** From the list, or from the empty page when there are no projects yet. */
export async function openAdd(page: Page): Promise<void> {
  await page.keyboard.press('Control+1')
  await page.getByRole('button', { name: 'Add project' }).click()
}
export async function addIdea(page: Page, name: string): Promise<void> {
  await openAdd(page)
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill(name)
  await page.keyboard.press('Enter')
  await expect(title(page)).toHaveText(name)
}
export async function writeNote(page: Page, text: string): Promise<void> {
  await page.getByRole('button', { name: /^(Write a note|Edit notes)$/ }).click()
  await page.getByRole('textbox', { name: 'Notes' }).fill(text)
  await page.getByRole('button', { name: 'Save' }).click()
}
