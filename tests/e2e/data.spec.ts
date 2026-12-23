import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron, test as base, type ElectronApplication, type Page } from '@playwright/test'
import { dataToken, FakeServices, githubToken } from './fakeServices'
import { expect, openSettings } from './launch'

interface Pc {
  app: ElectronApplication
  page: Page
  profile: string
  close: () => Promise<void>
}

/** A PC with its own profile, talking to services that only exist in this test. */
const test = base.extend<{ services: FakeServices; pc: (profile?: string) => Promise<Pc> }>({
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

const title = (page: Page) => page.getByRole('main').getByRole('heading', { level: 1 })

/** The three steps of the first run. */
async function connect(page: Page): Promise<void> {
  await page.getByRole('textbox', { name: 'GitHub token for the data repository' }).fill(dataToken)
  await page.getByRole('button', { name: 'Connect', exact: true }).click()
  await page.getByRole('textbox', { name: 'Repository, as owner/name' }).fill('example/fleet-data')
  await page.getByRole('button', { name: 'Connect', exact: true }).click()
  await page.getByRole('button', { name: 'Next' }).click()
  await page.getByRole('textbox', { name: 'GitHub token, read access only' }).fill(githubToken)
  await page.getByRole('button', { name: 'Connect', exact: true }).click()
  await expect(title(page)).toHaveText('Set your credit')
}
async function addIdea(page: Page, name: string): Promise<void> {
  await page.getByRole('banner').getByRole('button', { name: 'Add project' }).click()
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill(name)
  await page.keyboard.press('Enter')
  await expect(title(page)).toHaveText(name)
}
async function writeNote(page: Page, text: string): Promise<void> {
  await page.getByRole('button', { name: /^(Write a note|Edit notes)$/ }).click()
  await page.getByRole('textbox', { name: 'Notes' }).fill(text)
  await page.getByRole('button', { name: 'Save' }).click()
}

test('the first run connects both tokens, and a new project reaches GitHub', async ({ pc, services }) => {
  services.addRepo('example/shoreline-notes', { release: 'v1.2.0' })
  const { page, profile } = await pc()
  await connect(page)
  await page.getByRole('textbox', { name: 'Balance shown by your provider, in euros' }).fill('12,50')
  await page.getByRole('button', { name: 'Finish' }).click()

  await page.getByRole('banner').getByRole('button', { name: 'Add project' }).click()
  // The data repository is not one of the projects.
  await expect(page.getByRole('button', { name: /fleet-data/ })).toHaveCount(0)
  await page.getByRole('button', { name: /shoreline-notes/ }).click()
  await page.getByRole('main').getByRole('button', { name: 'Add project' }).click()
  await expect(page.getByText('1.2.0')).toBeVisible()

  await expect.poll(() => [...services.data.keys()].sort()).toEqual(['billing.json', 'projects/shoreline-notes.json'])
  expect(JSON.parse(services.data.get('projects/shoreline-notes.json') ?? '')).toMatchObject({
    schemaVersion: 1,
    repository: 'example/shoreline-notes',
    version: { source: 'github' }
  })
  expect(JSON.parse(services.data.get('billing.json') ?? '')).toMatchObject({ balance: { cents: 1250 } })

  // Tokens: only four characters in the interface, nothing readable in any file or on GitHub.
  await openSettings(page, 'Connections')
  await expect(page.getByText('••••••••••••1111')).toBeVisible()
  await expect(page.getByText('Connected', { exact: true })).toHaveCount(2)
  const state = await page.evaluate(async () => JSON.stringify(await window.shipyard.getState()))
  const saved = await Promise.all(
    (await readdir(profile, { recursive: true, withFileTypes: true }))
      .filter((file) => file.isFile() && file.name.endsWith('.json'))
      .map((file) => readFile(join(file.parentPath, file.name), 'latin1').catch(() => ''))
  )
  expect(saved.join('')).toContain('shoreline-notes')
  for (const place of [state, saved.join(''), [...services.data.values()].join('')])
    for (const token of [dataToken, githubToken]) expect(place).not.toContain(token)
})

test('works offline, and sends the changes later', async ({ pc, services }) => {
  const first = await pc()
  await connect(first.page)
  await first.page.getByRole('button', { name: 'Skip for now' }).click()
  await addIdea(first.page, 'Paper lantern')
  await expect.poll(() => services.data.size).toBe(1)
  await first.close()

  const { address } = services
  await services.stop()
  const second = await pc(first.profile)
  await expect(title(second.page)).toHaveText('Paper lantern')
  await writeNote(second.page, 'Written offline')
  await openSettings(second.page, 'Data')
  await expect(second.page.getByText('No connection. Shipyard uses the copy on this PC.')).toBeVisible()
  await expect(second.page.getByText('1 change waiting to be sent.')).toBeVisible()

  await services.start(Number(new URL(address).port))
  await second.page.getByRole('button', { name: 'Update now' }).click()
  await expect(second.page.getByText(/^Up to date/)).toBeVisible()
  expect(services.data.get('projects/paper-lantern.json')).toContain('Written offline')
})

test('two PCs that change the same project choose a version', async ({ pc, services }) => {
  const one = await pc()
  await connect(one.page)
  await one.page.getByRole('button', { name: 'Skip for now' }).click()
  await addIdea(one.page, 'Paper lantern')
  await expect.poll(() => services.data.size).toBe(1)

  // The other PC writes directly to GitHub, while this one is writing too.
  const path = 'projects/paper-lantern.json'
  const theirs = (services.data.get(path) ?? '').replace('"notes": ""', '"notes": "From the other PC"')
  services.data.set(path, theirs)
  await writeNote(one.page, 'From this PC')

  await expect(one.page.getByText('1 file changed on two PCs')).toBeVisible()
  await one.page.getByRole('complementary').getByRole('button', { name: 'Open' }).click()
  const conflict = one.page.getByRole('group', { name: 'Paper lantern' })
  await expect(conflict.getByText('From the other PC')).toBeVisible()
  await expect(conflict.getByText('From this PC')).toBeVisible()
  expect(services.data.get(path)).toBe(theirs)
  if (process.env['SCREENSHOTS']) await one.page.screenshot({ path: 'docs/screenshots/data-conflict.png', animations: 'disabled' })

  await conflict.getByRole('button', { name: 'Keep this PC’s' }).click()
  await expect(conflict).toBeHidden()
  await expect.poll(() => services.data.get(path)).toContain('From this PC')
})

test('refuses a public repository, one it cannot see, and explains a read-only token', async ({ pc, services }) => {
  services.addRepo('example/open-data', { isPrivate: false })
  const { page } = await pc()
  await page.getByRole('textbox', { name: 'GitHub token for the data repository' }).fill(dataToken)
  await page.getByRole('button', { name: 'Connect', exact: true }).click()
  const name = page.getByRole('textbox', { name: 'Repository, as owner/name' })
  await name.fill('example/open-data')
  await page.getByRole('button', { name: 'Connect', exact: true }).click()
  await expect(page.getByText('This repository is public, so Shipyard won’t use it.')).toBeVisible()
  await name.fill('example/missing')
  await page.getByRole('button', { name: 'Connect', exact: true }).click()
  await expect(page.getByText('The data token can’t see this repository.')).toBeVisible()
  expect(services.requests.filter((request) => request.startsWith('PUT'))).toEqual([])

  services.canWrite = false
  await name.fill('example/fleet-data')
  await page.getByRole('button', { name: 'Connect', exact: true }).click()
  await page.getByRole('button', { name: 'Next' }).click()
  await page.getByRole('button', { name: 'Skip for now' }).click()
  await page.getByRole('button', { name: 'Skip for now' }).click()
  await addIdea(page, 'Paper lantern')
  await openSettings(page, 'Connections')
  await expect(page.getByText('The data token can’t write here.')).toBeVisible()
})

test('stops using a data repository that becomes public', async ({ pc, services }) => {
  const { page } = await pc()
  await connect(page)
  await page.getByRole('button', { name: 'Skip for now' }).click()
  const repo = services.repos.get('example/fleet-data')
  if (repo) repo.isPrivate = false
  await addIdea(page, 'Secret idea')
  await openSettings(page, 'Connections')
  await expect(page.getByText('This repository is public, so Shipyard won’t use it.')).toBeVisible()
  expect(services.data.size).toBe(0)
})

test('a refused token is announced, and the projects stay', async ({ pc, services }) => {
  const first = await pc()
  await connect(first.page)
  await first.page.getByRole('button', { name: 'Skip for now' }).click()
  await addIdea(first.page, 'Paper lantern')
  await expect.poll(() => services.data.size).toBe(1)
  await first.close()

  services.tokens.delete(githubToken)
  const second = await pc(first.profile)
  await expect(second.page.getByText('GitHub refused the token.')).toBeVisible()
  await expect(title(second.page)).toHaveText('Paper lantern')
  await second.page.getByRole('complementary').getByRole('button', { name: 'Renew' }).click()
  await second.page.getByRole('button', { name: 'Renew token' }).click()
  services.tokens.add('invented-new-token-3333')
  await second.page.getByRole('textbox', { name: 'New token' }).fill('invented-new-token-3333')
  await second.page.getByRole('button', { name: 'Save' }).click()
  await expect(second.page.getByText('Refused')).toBeHidden()
})

test('announces a repository only when it is really new', async ({ pc, services }) => {
  services.addRepo('example/old-homepage')
  const first = await pc()
  await connect(first.page)
  await first.page.getByRole('button', { name: 'Skip for now' }).click()
  await expect(first.page.getByText('is new')).toHaveCount(0)
  await first.close()
  services.addRepo('example/mossy-cli')
  const second = await pc(first.profile)
  await expect(second.page.getByText('mossy-\u2060cli is new')).toBeVisible()
})

test('a broken file does not hide the others', async ({ pc, services }) => {
  services.data.set('projects/torn.json', '{ "schemaVersion": 1, "na')
  const { page } = await pc()
  await connect(page)
  await page.getByRole('button', { name: 'Skip for now' }).click()
  await addIdea(page, 'Paper lantern')
  await page.getByRole('complementary').getByRole('button', { name: 'Open' }).click()
  await expect(page.getByText('projects/torn.json')).toBeVisible()
  expect(services.data.get('projects/torn.json')).toBe('{ "schemaVersion": 1, "na')
})

test('demo mode contacts nobody, even with tokens saved', async ({ pc, services }) => {
  const { page } = await pc()
  await connect(page)
  await page.getByRole('button', { name: 'Skip for now' }).click()
  await openSettings(page, 'General')
  await page.getByRole('switch', { name: 'Demo mode' }).click()
  await page.keyboard.press('Control+1')
  await expect(page.getByRole('button', { name: /^Moonbot,/ })).toBeVisible()
  services.requests = []
  await page.getByRole('button', { name: 'Check now' }).click()
  await addIdea(page, 'Only a demo')
  await writeNote(page, 'Nothing leaves this PC')
  await page.waitForTimeout(2500)
  expect(services.requests).toEqual([])
  expect(services.data.size).toBe(0)
})
