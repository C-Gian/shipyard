// Runs gitleaks, which looks for secrets and personal data.
//   node scripts/gitleaks.mjs staged   what is about to be committed
//   node scripts/gitleaks.mjs all      the whole history and the current files
// The first run downloads a fixed version and checks its fingerprint.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const version = '8.30.1'
const builds = {
  'win32-x64': {
    file: `gitleaks_${version}_windows_x64.zip`,
    sha256: 'd29144deff3a68aa93ced33dddf84b7fdc26070add4aa0f4513094c8332afc4e',
    program: 'gitleaks.exe'
  },
  'linux-x64': {
    file: `gitleaks_${version}_linux_x64.tar.gz`,
    sha256: '551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb',
    program: 'gitleaks'
  }
}

const root = join(import.meta.dirname, '..')

async function install() {
  const build = builds[`${process.platform}-${process.arch}`]
  if (!build) throw new Error(`No gitleaks build for ${process.platform}-${process.arch}`)
  const folder = join(root, '.tools', `gitleaks-${version}`)
  const program = join(folder, build.program)
  if (existsSync(program)) return program

  console.log(`Downloading gitleaks ${version}...`)
  const response = await fetch(
    `https://github.com/gitleaks/gitleaks/releases/download/v${version}/${build.file}`
  )
  if (!response.ok) throw new Error(`Download failed: ${response.status}`)
  const archive = Buffer.from(await response.arrayBuffer())
  const found = createHash('sha256').update(archive).digest('hex')
  if (found !== build.sha256) throw new Error('The downloaded gitleaks is not the expected file')

  await mkdir(folder, { recursive: true })
  const archivePath = join(folder, build.file)
  await writeFile(archivePath, archive)
  // Windows' own tar opens zip files; the one in Git Bash does not.
  const tar =
    process.platform === 'win32' ? join(process.env.SystemRoot, 'System32', 'tar.exe') : 'tar'
  const extracted = spawnSync(tar, ['-xf', archivePath, '-C', folder, build.program])
  await rm(archivePath)
  if (extracted.status !== 0) throw new Error('Could not extract gitleaks')
  return program
}

function run(program, args) {
  const result = spawnSync(program, [...args, '--redact', '--no-banner', '--verbose'], {
    cwd: root,
    stdio: 'inherit'
  })
  return result.status === 0
}

function hasCommits() {
  return spawnSync('git', ['rev-parse', '--verify', '-q', 'HEAD'], { cwd: root }).status === 0
}

const mode = process.argv[2]
if (mode !== 'staged' && mode !== 'all') {
  console.error('Usage: node scripts/gitleaks.mjs staged|all')
  process.exit(2)
}

try {
  const program = await install()
  const passed =
    mode === 'staged'
      ? run(program, ['git', '--pre-commit', '--staged'])
      : [!hasCommits() || run(program, ['git']), run(program, ['dir', '.'])].every(Boolean)
  process.exit(passed ? 0 : 1)
} catch (error) {
  // If the check cannot run, nothing passes.
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
}
