import { expect, openSettings, test } from './launch'

test.describe('when a new version exists', () => {
  test.use({ switches: ['--demo=good', '--simulate-update=available'] })

  test('downloads it, with progress, only after a click', async ({ page }) => {
    await openSettings(page, 'Updates')
    await page.getByRole('button', { name: 'Check for updates' }).click()
    await expect(page.getByText('Version 9.9.9 is available.')).toBeVisible()
    await page.getByRole('button', { name: 'Download update' }).click()
    await expect(page.getByRole('progressbar')).toBeVisible()
    await page.getByRole('button', { name: 'Cancel' }).click()
    await page.getByRole('button', { name: 'Download update' }).click()
    await expect(page.getByRole('button', { name: 'Restart to update' })).toBeVisible()
  })
})

test('says when this is the latest version', async ({ page }) => {
    await openSettings(page, 'Updates')
  await page.getByRole('button', { name: 'Check for updates' }).click()
  await expect(page.getByText('You have the latest version.')).toBeVisible()
  await expect(page.getByText(/^Checked today at \d\d:\d\d\.$/)).toBeVisible()
})

for (const [kind, message] of [
  ['check-fails', 'Shipyard couldn’t look for updates.'],
  ['download-fails', 'The download stopped.']
] as const) {
  test.describe(kind, () => {
    test.use({ switches: ['--demo=good', `--simulate-update=${kind}`] })

    test('explains the problem and offers to try again', async ({ page }) => {
    await openSettings(page, 'Updates')
      await page.getByRole('button', { name: 'Check for updates' }).click()
      if (kind === 'download-fails') await page.getByRole('button', { name: 'Download update' }).click()
      await expect(page.getByText(message)).toBeVisible()
      await expect(page.getByRole('button', { name: 'Try again' })).toBeEnabled()
    })
  })
}
