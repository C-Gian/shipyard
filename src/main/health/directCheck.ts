import type { Fetch } from '../net/http'

export const checkTimeoutMs = 10_000

export type CheckResult =
  | { ok: true; ms: number }
  /** `answered`: the server is there, but it replied with an error. */
  | { ok: false; answered: boolean }

/** Opens an address like a browser would, and measures the time to the answer. */
export async function checkAddress(fetch: Fetch, url: string): Promise<CheckResult> {
  const started = performance.now()
  try {
    const response = await fetch(url, {
      headers: { 'User-Agent': 'Shipyard' },
      cache: 'no-store',
      credentials: 'omit',
      signal: AbortSignal.timeout(checkTimeoutMs)
    })
    const ms = Math.max(1, Math.round(performance.now() - started))
    // Only the answer matters, not the page.
    void response.body?.cancel().catch(() => undefined)
    return response.status < 400 ? { ok: true, ms } : { ok: false, answered: true }
  } catch {
    return { ok: false, answered: false }
  }
}
