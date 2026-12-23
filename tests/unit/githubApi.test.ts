import { describe, expect, it } from 'vitest'
import { ChangedElsewhereError, GitHubApi, ReadOnlyError } from '../../src/main/github/githubApi'
import { HttpError, NetworkError, UnexpectedAnswerError, type Fetch } from '../../src/main/net/http'

const token = 'invented-token'
const answering = (answer: (url: string, request: RequestInit) => Response): { api: GitHubApi; seen: string[] } => {
  const seen: string[] = []
  const fetch: Fetch = (url, request = {}) => {
    seen.push(`${request.method ?? 'GET'} ${url}`)
    return Promise.resolve(answer(url, request))
  }
  return { api: new GitHubApi(fetch, 'https://api.example.com', token), seen }
}
const json = (value: unknown, status = 200, headers = {}): Response => new Response(JSON.stringify(value), { status, headers })

describe('GitHubApi', () => {
  it('sends the token only as a header, and reads its expiry', async () => {
    const { api, seen } = answering((_url, { headers }) => {
      expect(headers).toMatchObject({ Authorization: `Bearer ${token}`, 'X-GitHub-Api-Version': '2026-03-10' })
      return json({}, 200, { 'github-authentication-token-expiration': '2027-05-01 10:00:00 UTC' })
    })
    await api.checkToken()
    expect(seen.join()).not.toContain(token)
    expect(api.expiresAt).toBe('2027-05-01T10:00:00.000Z')
  })

  it('reads every page of repositories, without archived ones', async () => {
    const repository = (n: number) => ({ full_name: `example/r${n}`, private: true, default_branch: 'main', archived: n === 1, pushed_at: null })
    const { api, seen } = answering((url) => json(Array.from({ length: url.endsWith('&page=1') ? 100 : 3 }, (_, n) => repository(n))))
    expect(await api.repositories()).toHaveLength(101)
    expect(seen).toHaveLength(2)
  })

  it('knows a missing release, a missing repository and an empty one', async () => {
    const missing = answering(() => json({}, 404)).api
    expect(await missing.latestRelease('example/a')).toBeNull()
    expect(await missing.repository('example/a')).toBeNull()
    expect(await answering(() => json({}, 409)).api.files('example/a', 'main')).toBeNull()
  })

  it('writes versions without the "v" of the tag', async () => {
    const { api } = answering(() => json({ tag_name: 'v1.4.0', published_at: '2027-02-01T00:00:00Z' }))
    expect(await api.latestRelease('example/a')).toEqual({ version: '1.4.0', publishedAt: '2027-02-01T00:00:00Z' })
  })

  it('refuses an incomplete list of files and strange answers', async () => {
    await expect(answering(() => json({ truncated: true, tree: [] })).api.files('example/a', 'main')).rejects.toBeInstanceOf(UnexpectedAnswerError)
    await expect(answering(() => new Response('<html>')).api.repositories()).rejects.toBeInstanceOf(UnexpectedAnswerError)
  })

  it.each([
    [409, ChangedElsewhereError],
    [422, ChangedElsewhereError],
    [403, ReadOnlyError],
    [500, HttpError]
  ])('explains an answer %i to a change', async (status, kind) => {
    await expect(answering(() => json({}, status)).api.write('example/a', 'x.json', 'è', 'sha')).rejects.toBeInstanceOf(kind)
  })

  it('does not take a limit on requests for a read-only token', async () => {
    const { api } = answering(() => json({}, 403, { 'retry-after': '30' }))
    await expect(api.write('example/a', 'x.json', '', null)).rejects.toMatchObject({ status: 403, retryAfterSeconds: 30 })
  })

  it('hides the address when there is no network', async () => {
    const api = new GitHubApi(() => Promise.reject(new Error('failed: https://secret.example.com')), 'https://api.example.com', token)
    const error: unknown = await api.checkToken().catch((reason: unknown) => reason)
    expect(error).toBeInstanceOf(NetworkError)
    expect(String(error)).not.toContain('example.com')
  })
})
