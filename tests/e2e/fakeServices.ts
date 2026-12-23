import { createHash } from 'node:crypto'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'

const shaOf = (text: string): string => createHash('sha1').update(text).digest('hex')

export const dataToken = 'invented-data-token-1111'
export const githubToken = 'invented-read-token-2222'
export const healthchecksKey = 'invented-checks-key-4444'
export const uptimeRobotKey = 'invented-robot-key-5555'

interface FakeRepo {
  isPrivate: boolean
  pushedAt: string
  release: string | null
  files: Map<string, string>
}

/** GitHub, Healthchecks.io, UptimeRobot and some sites, on this PC, with invented data. */
export class FakeServices {
  readonly #server: Server
  address = ''
  /** Every request, as "METHOD /path". Never tokens. */
  requests: string[] = []
  tokens = new Set([dataToken, githubToken])
  canWrite = true
  /** Invented sites, at /site/<name>: the status they answer, or null for no answer at all. */
  sites = new Map<string, number | null>()
  siteDelayMs = 0
  signals: { name: string; status: string; last_ping: string | null; unique_key: string }[] = []
  /** Interruptions of the first site, as UptimeRobot tells them. */
  incidents: { startedAt: string; resolvedAt: string | null }[] = []
  uptime = 100
  repos = new Map<string, FakeRepo>()

  constructor() {
    this.#server = createServer((request, response) => void this.#answer(request, response))
    this.addRepo('example/fleet-data')
  }

  addRepo(name: string, part: Partial<FakeRepo> = {}): FakeRepo {
    const repo = { isPrivate: true, pushedAt: '2027-03-01T10:00:00Z', release: null, files: new Map<string, string>(), ...part }
    this.repos.set(name, repo)
    return repo
  }

  get data(): Map<string, string> {
    const repo = this.repos.get('example/fleet-data')
    if (!repo) throw new Error('No data repository')
    return repo.files
  }

  async start(port = 0): Promise<void> {
    await new Promise<void>((resolve) => this.#server.listen(port, '127.0.0.1', resolve))
    this.address = `http://127.0.0.1:${(this.#server.address() as AddressInfo).port}`
  }

  async stop(): Promise<void> {
    this.#server.closeAllConnections()
    await new Promise((resolve) => this.#server.close(resolve))
  }

  async #answer(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const url = new URL(request.url ?? '/', this.address)
    this.requests.push(`${request.method ?? ''} ${url.pathname}`)
    if (url.pathname.startsWith('/site/')) {
      const status = this.sites.get(url.pathname.slice('/site/'.length)) ?? null
      if (status === null) request.socket.destroy()
      else
        setTimeout(() => {
          response.writeHead(status).end('hello')
        }, this.siteDelayMs)
      return
    }
    const chunks: Buffer[] = []
    for await (const chunk of request) chunks.push(chunk as Buffer)
    const text = Buffer.concat(chunks).toString()
    const body = (text ? JSON.parse(text) : {}) as Record<string, string>
    const [status, answer] = url.pathname.startsWith('/github/')
      ? this.#github(request, url.pathname.slice('/github'.length), body)
      : url.pathname.startsWith('/healthchecks/')
        ? request.headers['x-api-key'] === healthchecksKey
          ? [200, { checks: this.signals }]
          : [401, {}]
        : url.pathname.startsWith('/uptimerobot/')
          ? this.#uptimeRobot(request, url)
          : [404, {}]
    response.writeHead(status, { 'Content-Type': 'application/json' })
    response.end(typeof answer === 'string' ? answer : JSON.stringify(answer))
  }

  #uptimeRobot({ headers }: IncomingMessage, url: URL): [number, unknown] {
    if (headers.authorization !== `Bearer ${uptimeRobotKey}`) return [401, {}]
    const path = url.pathname.slice('/uptimerobot'.length)
    const [first] = this.sites.keys()
    if (path === '/monitors') return [200, { nextLink: null, data: [{ id: 7, url: `${this.address}/site/${first ?? ''}` }] }]
    if (path === '/incidents')
      return [200, { nextLink: null, data: this.incidents.map((incident) => ({ ...incident, monitor: { id: 7 } })) }]
    if (path === '/monitors/7/stats/uptime') return [200, { uptime: this.uptime }]
    if (path === '/monitors/7/stats/response-time') {
      const from = Date.parse(url.searchParams.get('from') ?? '')
      // The monitor was made ten days ago: before that there is nothing.
      const time_series = Array.from({ length: 10 * 24 }, (_, hour) => ({
        timestamp: new Date(from + (20 * 24 + hour) * 3_600_000).toISOString(),
        value: 180 + (hour % 9) * 12
      }))
      return [200, { time_series }]
    }
    return [404, {}]
  }

  #github({ method = 'GET', headers }: IncomingMessage, path: string, body: Record<string, string>): [number, unknown] {
    const token = headers.authorization?.replace('Bearer ', '') ?? ''
    if (!this.tokens.has(token)) return [401, { message: 'Bad credentials' }]
    const describe = (name: string, repo: FakeRepo) => ({
      full_name: name,
      private: repo.isPrivate,
      default_branch: 'main',
      archived: false,
      pushed_at: repo.pushedAt
    })
    if (path === '/' || path === '/user') return [200, {}]
    if (path === '/user/repos')
      return [200, token === githubToken ? [...this.repos].map(([name, repo]) => describe(name, repo)) : []]

    const match = /^\/repos\/([^/]+\/[^/]+)(?:\/(.*))?$/.exec(path)
    const name = match?.[1] ?? ''
    const rest = match?.[2] ?? ''
    const repo = this.repos.get(name)
    if (!repo) return [404, {}]
    if (rest === '') return [200, describe(name, repo)]
    if (rest === 'releases/latest')
      return repo.release === null ? [404, {}] : [200, { tag_name: repo.release, published_at: '2027-02-20T09:00:00Z' }]
    if (rest.startsWith('git/trees/'))
      return repo.files.size === 0
        ? [409, {}]
        : [200, { truncated: false, tree: [...repo.files].map(([file, content]) => ({ path: file, type: 'blob', sha: shaOf(content) })) }]
    if (rest.startsWith('git/blobs/')) {
      const content = [...repo.files.values()].find((value) => shaOf(value) === rest.slice('git/blobs/'.length))
      return content === undefined ? [404, {}] : [200, content]
    }
    if (rest.startsWith('contents/')) {
      if (token !== dataToken || !this.canWrite) return [403, {}]
      const file = decodeURIComponent(rest.slice('contents/'.length))
      const current = repo.files.get(file)
      if ((current === undefined ? undefined : shaOf(current)) !== body['sha']) return [409, {}]
      if (method === 'DELETE') {
        repo.files.delete(file)
        return [200, {}]
      }
      const content = Buffer.from(body['content'] ?? '', 'base64').toString('utf8')
      repo.files.set(file, content)
      return [200, { content: { sha: shaOf(content) } }]
    }
    return [404, {}]
  }
}
