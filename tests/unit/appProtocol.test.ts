import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { resolveAppFile, serveAppFile } from '../../src/main/appProtocol'
import { contentSecurityPolicy } from '../../src/main/csp'

let folder: string
let root: string

beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), 'shipyard-test-'))
  root = join(folder, 'renderer')
  await mkdir(root)
  await writeFile(join(root, 'index.html'), '<p>page</p>')
  await writeFile(join(root, 'data.json'), '{}')
  await writeFile(join(folder, 'outside.html'), 'outside')
})

afterAll(() => rm(folder, { recursive: true, force: true }))

describe('resolveAppFile', () => {
  it('finds files inside the interface folder', () => {
    expect(resolveAppFile(root, 'app://shipyard/assets/a.js')).toBe(resolve(root, 'assets/a.js'))
  })

  it.each([
    'app://shipyard/',
    'app://other/index.html',
    'app://shipyard/..%2Foutside.html',
    'app://shipyard/..%5Coutside.html',
    'app://shipyard/%2e%2e%2f%2e%2e%2foutside.html',
    'app://shipyard/%00index.html',
    'app://shipyard/%E0%A4%A',
    'nonsense'
  ])('refuses %s', (url) => {
    expect(resolveAppFile(root, url)).toBeNull()
  })
})

describe('serveAppFile', () => {
  it('serves a page with the security policy', async () => {
    const response = await serveAppFile(root, new Request('app://shipyard/index.html'))
    expect(response.status).toBe(200)
    expect(await response.text()).toBe('<p>page</p>')
    expect(response.headers.get('Content-Security-Policy')).toBe(contentSecurityPolicy)
  })

  it.each(['missing.html', 'data.json', '..%2Foutside.html'])('answers 404 for %s', async (path) => {
    const response = await serveAppFile(root, new Request(`app://shipyard/${path}`))
    expect(response.status).toBe(404)
  })
})

describe('contentSecurityPolicy', () => {
  it('allows no network and no inline or evaluated code', () => {
    expect(contentSecurityPolicy).toContain("default-src 'none'")
    expect(contentSecurityPolicy).toContain("connect-src 'none'")
    expect(contentSecurityPolicy).not.toMatch(/unsafe|http|data:|\*/)
  })
})
