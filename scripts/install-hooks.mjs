// Runs after `npm install`: tells Git to use the hooks kept in this repository.
import { execFileSync } from 'node:child_process'

try {
  execFileSync('git', ['config', '--local', 'core.hooksPath', '.githooks'], { stdio: 'ignore' })
} catch {
  console.warn('Git hooks not installed: this folder is not a Git repository.')
}
