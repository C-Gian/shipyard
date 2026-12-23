import { z } from 'zod'
import type { FileVersion } from '../data/dataStore'
import { HttpError, readJson, readText, send, UnexpectedAnswerError, type Fetch, type HttpRequest } from '../net/http'

// https://docs.github.com/en/rest, version 2026-03-10.
const apiVersion = '2026-03-10'

const repositorySchema = z.object({
  full_name: z.string(),
  private: z.boolean(),
  default_branch: z.string(),
  archived: z.boolean().optional(),
  pushed_at: z.string().nullish()
})
const treeSchema = z.object({
  truncated: z.boolean(),
  tree: z.array(z.object({ path: z.string(), type: z.string(), sha: z.string() }))
})
const writtenSchema = z.object({ content: z.object({ sha: z.string() }) })
const releaseSchema = z.object({ tag_name: z.string(), published_at: z.string().nullable() })

export interface RepositoryInfo {
  fullName: string
  isPrivate: boolean
  branch: string
}

/** The file changed on GitHub after it was read here. */
export class ChangedElsewhereError extends Error {}
/** The token can read this repository but not write it. */
export class ReadOnlyError extends Error {}

const path = (value: string): string => value.split('/').map(encodeURIComponent).join('/')

export class GitHubApi {
  /** When the token stops working, if GitHub says it. */
  expiresAt: string | null = null

  constructor(
    private readonly fetch: Fetch,
    private readonly base: string,
    private readonly token: string
  ) {}

  async #send(address: string, request: HttpRequest = {}, accept = 'application/vnd.github+json'): Promise<Response> {
    const response = await send(this.fetch, `${this.base}${address}`, {
      ...request,
      headers: { Accept: accept, Authorization: `Bearer ${this.token}`, 'X-GitHub-Api-Version': apiVersion }
    })
    // Not in the documentation, so it may be missing: "2027-05-01 10:00:00 UTC".
    const expires = Date.parse((response.headers.get('github-authentication-token-expiration') ?? '').replace(' UTC', 'Z').replace(' ', 'T'))
    if (!Number.isNaN(expires)) this.expiresAt = new Date(expires).toISOString()
    return response
  }

  /** Fails with 401 when the token is not valid. */
  async checkToken(): Promise<void> {
    await this.#send('/user')
  }

  /** Null when it does not exist, or this token cannot see it. */
  async repository(fullName: string): Promise<RepositoryInfo | null> {
    try {
      const found = await readJson(await this.#send(`/repos/${path(fullName)}`), repositorySchema)
      return { fullName: found.full_name, isPrivate: found.private, branch: found.default_branch }
    } catch (error) {
      if (error instanceof HttpError && error.status === 404) return null
      throw error
    }
  }

  /** The user's repositories, the last changed first. Archived ones are left out. */
  async repositories(): Promise<{ fullName: string; updatedAt: string | null }[]> {
    const all: { fullName: string; updatedAt: string | null }[] = []
    for (let page = 1; page <= 20; page++) {
      const found = await readJson(
        await this.#send(`/user/repos?per_page=100&sort=pushed&page=${page}`),
        z.array(repositorySchema)
      )
      all.push(
        ...found.filter(({ archived }) => !archived).map((r) => ({ fullName: r.full_name, updatedAt: r.pushed_at ?? null }))
      )
      if (found.length < 100) break
    }
    return all
  }

  /** Null when there is no published release. */
  async latestRelease(fullName: string): Promise<{ version: string; publishedAt: string | null } | null> {
    try {
      const release = await readJson(await this.#send(`/repos/${path(fullName)}/releases/latest`), releaseSchema)
      return { version: release.tag_name.replace(/^v(?=\d)/i, ''), publishedAt: release.published_at }
    } catch (error) {
      if (error instanceof HttpError && error.status === 404) return null
      throw error
    }
  }

  /** Every file with its fingerprint. Null for a repository that is still empty. */
  async files(fullName: string, branch: string): Promise<Map<string, string> | null> {
    let answer
    try {
      answer = await readJson(
        await this.#send(`/repos/${path(fullName)}/git/trees/${encodeURIComponent(branch)}?recursive=1`),
        treeSchema
      )
    } catch (error) {
      if (error instanceof HttpError && (error.status === 404 || error.status === 409)) return null
      throw error
    }
    // A partial list would look like files that were deleted.
    if (answer.truncated) throw new UnexpectedAnswerError('Too many files')
    return new Map(answer.tree.filter(({ type }) => type === 'blob').map((file) => [file.path, file.sha]))
  }

  async read(fullName: string, sha: string): Promise<FileVersion> {
    const response = await this.#send(`/repos/${path(fullName)}/git/blobs/${encodeURIComponent(sha)}`, {}, 'application/vnd.github.raw+json')
    return { sha, text: await readText(response) }
  }

  /** Creates or updates a file, only if it is still at `sha`. Gives its new fingerprint. */
  async write(fullName: string, file: string, text: string, sha: string | null): Promise<string> {
    const response = await this.#change(fullName, file, 'PUT', {
      message: `${sha === null ? 'Add' : 'Update'} ${file}`,
      content: Buffer.from(text, 'utf8').toString('base64'),
      ...(sha !== null && { sha })
    })
    return (await readJson(response, writtenSchema)).content.sha
  }

  async delete(fullName: string, file: string, sha: string): Promise<void> {
    await this.#change(fullName, file, 'DELETE', { message: `Delete ${file}`, sha })
  }

  async #change(fullName: string, file: string, method: string, body: object): Promise<Response> {
    try {
      return await this.#send(`/repos/${path(fullName)}/contents/${path(file)}`, { method, body })
    } catch (error) {
      if (error instanceof HttpError) {
        // The documentation does not say which one a different `sha` gives.
        if (error.status === 409 || error.status === 422) throw new ChangedElsewhereError()
        if (error.status === 404 && method === 'DELETE') throw new ChangedElsewhereError()
        if (error.status === 403 && error.retryAfterSeconds === null) throw new ReadOnlyError()
      }
      throw error
    }
  }
}
