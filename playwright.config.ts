import { defineConfig } from '@playwright/test'

// Tests start the built app: run `npm run build` first, or `npm run check`.
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  workers: process.env['CI'] ? 2 : 4,
  forbidOnly: Boolean(process.env['CI']),
  timeout: 30_000,
  // On GitHub, failures also become notes that anyone can read.
  reporter: process.env['CI'] ? [['list'], ['github']] : 'list'
})
