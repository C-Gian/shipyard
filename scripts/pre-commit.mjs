// Runs before every commit, from .githooks/pre-commit.
import { execFileSync, spawnSync } from 'node:child_process'
import { join } from 'node:path'

// Author and committer addresses are public forever once pushed.
for (const name of ['GIT_AUTHOR_IDENT', 'GIT_COMMITTER_IDENT']) {
  const identity = execFileSync('git', ['var', name], { encoding: 'utf8' })
  if (!/<[^<>]+@users\.noreply\.github\.com>/.test(identity)) {
    console.error('Commit stopped: this repository only accepts a GitHub noreply address.')
    console.error('Set yours, for this repository only:')
    console.error('  git config --local user.email "ID+USERNAME@users.noreply.github.com"')
    console.error('You find it on GitHub, in Settings > Emails.')
    process.exit(1)
  }
}

const check = spawnSync(process.execPath, [join(import.meta.dirname, 'gitleaks.mjs'), 'staged'], {
  stdio: 'inherit'
})
if (check.status !== 0) console.error('Commit stopped: see the gitleaks message above.')
process.exit(check.status ?? 1)
