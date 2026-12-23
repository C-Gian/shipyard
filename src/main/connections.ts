import { noToken, tokenKinds, type TokenKind, type TokenView } from '../shared/state'
import { HttpError, NetworkError } from './net/http'
import type { TokenVault } from './secrets'

/** What is known about each token: is it there, does it work, until when. */
export class Connections {
  readonly #status = new Map<TokenKind, Pick<TokenView, 'status' | 'expiresAt'>>()

  constructor(
    readonly vault: TokenVault,
    private readonly onChange: () => void
  ) {}

  view(): Record<TokenKind, TokenView> {
    const views = tokenKinds.map((kind): [TokenKind, TokenView] => {
      const lastFour = this.vault.lastFour(kind)
      const status = this.#status.get(kind) ?? { status: 'checking', expiresAt: null }
      return [kind, lastFour === null ? noToken : { lastFour, ...status }]
    })
    return Object.fromEntries(views) as Record<TokenKind, TokenView>
  }

  set(kind: TokenKind, status: 'checking' | 'connected' | 'rejected' | 'unreachable', expiresAt?: string | null): void {
    const before = this.#status.get(kind)
    const after = { status, expiresAt: expiresAt === undefined ? (before?.expiresAt ?? null) : expiresAt }
    if (before?.status === after.status && before.expiresAt === after.expiresAt) return
    this.#status.set(kind, after)
    this.onChange()
  }

  /** What an error says about the token. A server in trouble says nothing. */
  failed(kind: TokenKind, error: unknown): void {
    if (error instanceof HttpError && error.status === 401) this.set(kind, 'rejected')
    else if (this.#status.get(kind)?.status !== 'connected' || error instanceof NetworkError) this.set(kind, 'unreachable')
  }

  forget(kind: TokenKind): void {
    this.vault.remove(kind)
    this.#status.delete(kind)
    this.onChange()
  }
}
