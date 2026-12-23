import type { z } from 'zod'

export type Fetch = (url: string, options?: RequestInit) => Promise<Response>

/** The other side could not be reached: no network, wrong name, too slow. */
export class NetworkError extends Error {}

/** The other side answered, but not with what was asked. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly retryAfterSeconds: number | null = null
  ) {
    super(`HTTP ${status}`)
  }
}

/** The answer does not look like its documentation. */
export class UnexpectedAnswerError extends Error {}

const timeoutMs = 20_000

export interface HttpRequest {
  method?: string
  headers?: Record<string, string>
  body?: unknown
}

/** One request with a time limit. It never reuses an old answer. */
export async function send(fetch: Fetch, url: string, { method = 'GET', headers = {}, body }: HttpRequest = {}): Promise<Response> {
  let response: Response
  try {
    response = await fetch(url, {
      method,
      headers: { 'User-Agent': 'Shipyard', ...headers, ...(body !== undefined && { 'Content-Type': 'application/json' }) },
      ...(body !== undefined && { body: JSON.stringify(body) }),
      cache: 'no-store',
      credentials: 'omit',
      signal: AbortSignal.timeout(timeoutMs)
    })
  } catch {
    // The original error may hold the address: it is not passed on.
    throw new NetworkError('Not reachable')
  }
  if (response.ok) return response
  const wait = Number(response.headers.get('retry-after') ?? NaN)
  throw new HttpError(response.status, Number.isFinite(wait) ? wait : null)
}

export async function readText(response: Response): Promise<string> {
  try {
    return await response.text()
  } catch {
    throw new NetworkError('Interrupted')
  }
}

export async function readJson<T>(response: Response, schema: z.ZodType<T>): Promise<T> {
  const text = await readText(response)
  try {
    return schema.parse(JSON.parse(text))
  } catch {
    throw new UnexpectedAnswerError('Unexpected answer')
  }
}

/** Runs a few tasks at a time, in order of start. */
export async function inGroups<T, R>(items: readonly T[], size: number, task: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = []
  for (let start = 0; start < items.length; start += size)
    results.push(...(await Promise.all(items.slice(start, start + size).map(task))))
  return results
}
