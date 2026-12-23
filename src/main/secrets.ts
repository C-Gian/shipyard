import { join } from 'node:path'
import { z } from 'zod'
import { tokenKinds, type TokenKind } from '../shared/state'
import { readJson, writeJson } from './data/jsonFile'

/** Raised when Windows cannot encrypt: a token is then refused, never saved in clear. */
export class NoEncryptionError extends Error {}

/** Electron's safeStorage, or a fake one in tests. */
export interface Encryption {
  isAsyncEncryptionAvailable(): Promise<boolean>
  encryptStringAsync(text: string): Promise<Buffer>
  decryptStringAsync(encrypted: Buffer): Promise<{ result: string }>
}

const savedSchema = z.partialRecord(z.enum(tokenKinds), z.object({ encrypted: z.base64(), lastFour: z.string().max(4) }))
type Saved = z.infer<typeof savedSchema>

/** Tokens, encrypted on this PC with the Windows account. They never leave the main process. */
export class TokenVault {
  readonly #path: string
  readonly #encryption: Encryption
  readonly #tokens = new Map<TokenKind, string>()
  #saved: Saved
  available = true

  constructor(folder: string, encryption: Encryption) {
    this.#path = join(folder, 'tokens.json')
    this.#encryption = encryption
    const saved = savedSchema.safeParse(readJson(this.#path))
    this.#saved = saved.success ? saved.data : {}
  }

  /** Decrypts what was saved. A token of another account or PC cannot be read, and is asked again. */
  async open(): Promise<void> {
    this.available = await this.#encryption.isAsyncEncryptionAvailable().catch(() => false)
    if (!this.available) return
    for (const kind of tokenKinds) {
      const saved = this.#saved[kind]
      if (!saved) continue
      try {
        const { result } = await this.#encryption.decryptStringAsync(Buffer.from(saved.encrypted, 'base64'))
        this.#tokens.set(kind, result)
      } catch {
        // Stays without a token: the interface shows it as not connected.
      }
    }
  }

  get(kind: TokenKind): string | null {
    return this.#tokens.get(kind) ?? null
  }

  lastFour(kind: TokenKind): string | null {
    return this.#tokens.has(kind) ? (this.#saved[kind]?.lastFour ?? null) : null
  }

  async save(kind: TokenKind, token: string): Promise<void> {
    if (!(await this.#encryption.isAsyncEncryptionAvailable().catch(() => false))) throw new NoEncryptionError()
    let encrypted
    try {
      encrypted = await this.#encryption.encryptStringAsync(token)
    } catch {
      throw new NoEncryptionError()
    }
    this.available = true
    this.#saved = { ...this.#saved, [kind]: { encrypted: encrypted.toString('base64'), lastFour: token.slice(-4) } }
    writeJson(this.#path, this.#saved)
    this.#tokens.set(kind, token)
  }

  remove(kind: TokenKind): void {
    this.#saved = Object.fromEntries(Object.entries(this.#saved).filter(([name]) => name !== kind))
    writeJson(this.#path, this.#saved)
    this.#tokens.delete(kind)
  }
}
