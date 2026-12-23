import { z } from 'zod'
import { historyDays } from '../../shared/state'
import { HttpError, readJson, send, type Fetch } from '../net/http'
import { spanOf, type Watched } from './history'

// https://uptimerobot.com/api/v3/
const monitorsSchema = z.object({
  nextLink: z.string().nullish(),
  data: z.array(z.object({ id: z.number(), url: z.string().nullish() }))
})
const incidentsSchema = z.object({
  nextLink: z.string().nullish(),
  data: z.array(
    z.object({
      monitor: z.object({ id: z.number() }),
      startedAt: z.string(),
      resolvedAt: z.string().nullish()
    })
  )
})
const uptimeSchema = z.object({ uptime: z.number() })
const responseTimeSchema = z.object({
  time_series: z.array(z.object({ timestamp: z.string(), value: z.number() })).optional()
})

/** The same address written in two ways: capital letters, final slash. */
export function sameAddress(url: string): string {
  try {
    const { host, pathname, search } = new URL(url)
    return `${host}${pathname.replace(/\/$/, '')}${search}`
  } catch {
    return url
  }
}

/** Only the cursor is taken: a link in an answer never decides where the key goes. */
function cursorOf(nextLink: string | null | undefined): string | null {
  if (!nextLink) return null
  try {
    return new URL(nextLink, 'https://example.com').searchParams.get('cursor')
  } catch {
    return null
  }
}

const wait = (ms: number, stop: AbortSignal): Promise<void> =>
  new Promise((resolve, reject) => {
    if (stop.aborted) {
      reject(new Error('Stopped'))
      return
    }
    const timer = setTimeout(resolve, ms)
    stop.addEventListener('abort', () => {
      clearTimeout(timer)
      reject(new Error('Stopped'))
    }, { once: true })
  })

export class UptimeRobot {
  #lastRequest = 0

  constructor(
    private readonly fetch: Fetch,
    private readonly base: string,
    private readonly key: string,
    /** The free plan allows 10 requests a minute. */
    private readonly paceMs: number,
    private readonly stop: AbortSignal
  ) {}

  async #get<T>(address: string, schema: z.ZodType<T>, retry = true): Promise<T> {
    const pause = this.#lastRequest + this.paceMs - Date.now()
    if (pause > 0) await wait(pause, this.stop)
    this.#lastRequest = Date.now()
    try {
      return await readJson(
        await send(this.fetch, `${this.base}${address}`, { headers: { Authorization: `Bearer ${this.key}` } }),
        schema
      )
    } catch (error) {
      if (!retry || !(error instanceof HttpError) || error.status !== 429) throw error
      await wait(Math.min(error.retryAfterSeconds ?? 60, 120) * 1000, this.stop)
      return this.#get(address, schema, false)
    }
  }

  async #pages<T>(address: string, schema: z.ZodType<{ nextLink?: string | null | undefined; data: T[] }>): Promise<T[]> {
    const all: T[] = []
    let cursor: string | null = null
    for (let page = 0; page < 20; page++) {
      const answer: { nextLink?: string | null | undefined; data: T[] } = await this.#get(
        cursor === null ? address : `${address}&cursor=${encodeURIComponent(cursor)}`,
        schema
      )
      all.push(...answer.data)
      const next = cursorOf(answer.nextLink)
      if (next === null || next === cursor) break
      cursor = next
    }
    return all
  }

  /** Monitors by address. Also tells whether the key works. */
  async monitors(): Promise<Map<string, number>> {
    const found = await this.#pages('/monitors?limit=200', monitorsSchema)
    return new Map(found.flatMap(({ id, url }) => (url ? [[sameAddress(url), id] as const] : [])))
  }

  /** The interruptions of the last 30 days, by monitor. */
  async incidents(now: number): Promise<Map<number, Watched['incidents']>> {
    const after = new Date(now - historyDays * 86_400_000).toISOString()
    const found = await this.#pages(
      `/incidents?limit=200&type=Downtime&started_after=${encodeURIComponent(after)}`,
      incidentsSchema
    )
    const byMonitor = new Map<number, Watched['incidents']>()
    for (const { monitor, startedAt, resolvedAt } of found) {
      if (Number.isNaN(Date.parse(startedAt))) continue
      const end = resolvedAt && !Number.isNaN(Date.parse(resolvedAt)) ? resolvedAt : null
      byMonitor.set(monitor.id, [...(byMonitor.get(monitor.id) ?? []), { start: startedAt, end }])
    }
    return byMonitor
  }

  async watched(id: number, incidents: Watched['incidents'], now: number): Promise<Watched> {
    const from = new Date(now - historyDays * 86_400_000).toISOString()
    const range = `from=${encodeURIComponent(from)}&to=${encodeURIComponent(new Date(now).toISOString())}`
    const { uptime } = await this.#get(`/monitors/${id}/stats/uptime?${range}`, uptimeSchema)
    const { time_series = [] } = await this.#get(
      `/monitors/${id}/stats/response-time?${range}&includeTimeSeries=true`,
      responseTimeSchema
    )
    const spans = new Map<number, number[]>()
    for (const { timestamp, value } of time_series) {
      const time = Date.parse(timestamp)
      if (!Number.isNaN(time)) spans.set(spanOf(time), [...(spans.get(spanOf(time)) ?? []), value])
    }
    return {
      averages: Object.fromEntries([...spans].map(([span, values]) => [span, values.reduce((a, b) => a + b, 0) / values.length])),
      // A monitor that never saw anything has no percentage to show.
      uptimePercent: spans.size === 0 && incidents.length === 0 ? null : uptime,
      incidents
    }
  }
}
