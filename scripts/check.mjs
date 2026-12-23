// Every check of the project. Independent ones run together; the tests on the
// real app come last because they need the build.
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

const first = await Promise.all(['typecheck', 'lint', 'test', 'secrets', 'build'].map(run))
const passed = first.every(Boolean) && (await run('test:e2e'))
if (!first.every(Boolean)) console.log('Skipped test:e2e: fix the errors above first.')
process.exit(passed ? 0 : 1)
