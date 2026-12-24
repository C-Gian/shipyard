import { createHash } from 'node:crypto'
import type { RemoteFiles } from '../../src/main/data/synchronizer'
import { ChangedElsewhereError } from '../../src/main/github/githubApi'

export const shaOf = (text: string): string => createHash('sha1').update(text).digest('hex')

/** A data repository in memory, as strict as GitHub about fingerprints. */
export class FakeRepository implements RemoteFiles {
  files = new Map<string, string>()
  writes = 0
  /** Runs just before a change, like another PC being faster. */
  beforeChange: (() => void) | null = null

  list() {
    return Promise.resolve(this.files.size === 0 ? null : new Map([...this.files].map(([path, text]) => [path, shaOf(text)])))
  }
  read(sha: string) {
    const text = [...this.files.values()].find((content) => shaOf(content) === sha)
    return text === undefined ? Promise.reject(new Error('Missing')) : Promise.resolve({ sha, text })
  }
  #check(path: string, sha: string | null): void {
    this.beforeChange?.()
    this.beforeChange = null
    const now = this.files.get(path)
    if ((now === undefined ? null : shaOf(now)) !== sha) throw new ChangedElsewhereError()
    this.writes++
  }
  async write(path: string, text: string, sha: string | null) {
    await Promise.resolve()
    this.#check(path, sha)
    this.files.set(path, text)
    return shaOf(text)
  }
  async delete(path: string, sha: string) {
    await Promise.resolve()
    this.#check(path, sha)
    this.files.delete(path)
  }
}
