// Makes docs/screenshots again from the built app, with invented data.
import { spawnSync } from 'node:child_process'

const { status } = spawnSync('npx playwright test screenshots data migration', {
  shell: true,
  stdio: 'inherit',
  env: { ...process.env, SCREENSHOTS: '1' }
})
process.exit(status ?? 1)
