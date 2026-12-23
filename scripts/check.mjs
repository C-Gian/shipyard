// Every check of the project. Independent ones run together. The tests on the
// real app need the build; only lint, which uses one core, may still be running.
import { spawn } from 'node:child_process'

function run(script) {
  return new Promise((resolve) => {
    const started = Date.now()
    const child = spawn(`npm run --silent ${script}`, { shell: true })
    let output = ''
    child.stdout.on('data', (data) => (output += data))
    child.stderr.on('data', (data) => (output += data))
    child.on('close', (code) => {
      const seconds = ((Date.now() - started) / 1000).toFixed(1)
      console.log(`${code === 0 ? 'ok    ' : 'FAILED'} ${script} (${seconds} s)`)
      if (code !== 0) console.log(output)
      resolve(code === 0)
    })
  })
}

const lint = run('lint')
const first = (await Promise.all(['typecheck', 'test', 'secrets', 'build'].map(run))).every(Boolean)
if (!first) console.log('Skipped test:e2e: fix the errors above first.')
const app = first && (await run('test:e2e'))
process.exit((await lint) && app ? 0 : 1)
