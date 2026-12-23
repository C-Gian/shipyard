import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { NoEncryptionError, TokenVault, type Encryption } from '../../src/main/secrets'

const invented = 'invented-token-abcd'
let folder: string
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'shipyard-vault-'))
})
afterEach(() => {
  rmSync(folder, { recursive: true })
})

/** Turns text around instead of encrypting it. */
const encryption = (available = true): Encryption => ({
  isAsyncEncryptionAvailable: () => Promise.resolve(available),
  encryptStringAsync: (text) => Promise.resolve(Buffer.from(Array.from(text).reverse().join(''))),
  decryptStringAsync: (data) => Promise.resolve({ result: Array.from(data.toString()).reverse().join('') })
})

describe('TokenVault', () => {
  it('never writes the token, and reads it back the next time', async () => {
    const vault = new TokenVault(folder, encryption())
    await vault.open()
    await vault.save('github', invented)
    const written = readFileSync(join(folder, 'tokens.json'), 'utf8')
    expect(written).not.toContain(invented)
    expect(written).not.toContain(Buffer.from(invented).toString('base64'))

    const next = new TokenVault(folder, encryption())
    await next.open()
    expect(next.get('github')).toBe(invented)
    expect(next.lastFour('github')).toBe('abcd')
    next.remove('github')
    expect(next.get('github')).toBeNull()
    expect(readFileSync(join(folder, 'tokens.json'), 'utf8')).toBe('{}\n')
  })

  it('refuses tokens when Windows cannot encrypt', async () => {
    const vault = new TokenVault(folder, encryption(false))
    await vault.open()
    expect(vault.available).toBe(false)
    await expect(vault.save('data', invented)).rejects.toBeInstanceOf(NoEncryptionError)
    expect(existsSync(join(folder, 'tokens.json'))).toBe(false)
    expect(vault.get('data')).toBeNull()
  })

  it('asks again for a token that this account cannot decrypt', async () => {
    const vault = new TokenVault(folder, encryption())
    await vault.save('data', invented)
    const other = new TokenVault(folder, { ...encryption(), decryptStringAsync: () => Promise.reject(new Error('Other account')) })
    await other.open()
    expect(other.get('data')).toBeNull()
    expect(other.lastFour('data')).toBeNull()
  })
})
