import { z } from 'zod'
import { readJson, send, type Fetch } from '../net/http'

// https://healthchecks.io/docs/api/, version 3.
const answerSchema = z.object({
  checks: z.array(
    z.object({
      name: z.string(),
      slug: z.string().optional(),
      status: z.string(),
      last_ping: z.string().nullable(),
      /** Only a read-only key gives it. */
      unique_key: z.string().optional()
    })
  )
})

export interface Signal {
  key: string
  name: string
  status: string
  lastPing: string | null
}

/** The key can change things on Healthchecks.io: Shipyard only wants to read. */
export class NotReadOnlyError extends Error {}

export async function readSignals(fetch: Fetch, base: string, key: string): Promise<Signal[]> {
  const response = await send(fetch, `${base}/api/v3/checks/`, { headers: { 'X-Api-Key': key } })
  const { checks } = await readJson(response, answerSchema)
  return checks.map(({ name, slug, status, last_ping, unique_key }) => {
    // With another key the answer holds the secret address of each check.
    if (unique_key === undefined) throw new NotReadOnlyError()
    return { key: unique_key, name: name || slug || unique_key.slice(0, 8), status, lastPing: last_ping }
  })
}
