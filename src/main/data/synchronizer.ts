import { ChangedElsewhereError } from '../github/githubApi'
import { inGroups, UnexpectedAnswerError } from '../net/http'
import { fileKind, type DataStore, type FileVersion } from './dataStore'

/** The data repository, seen as a folder of files. */
export interface RemoteFiles {
  /** Path and fingerprint of every file. Null when the repository is empty. */
  list(): Promise<Map<string, string> | null>
  read(sha: string): Promise<FileVersion>
  write(path: string, text: string, sha: string | null): Promise<string>
  delete(path: string, sha: string): Promise<void>
}

/**
 * Takes what changed on GitHub, then sends what changed here. A file that
 * changed in both places becomes a conflict: nothing is overwritten.
 */
export async function synchronize(store: DataStore, remote: RemoteFiles): Promise<void> {
  await pull(store, remote)
  // Another PC may write between reading and sending: look again, once.
  if (!(await push(store, remote))) {
    await pull(store, remote)
    await push(store, remote)
  }
}

async function pull(store: DataStore, remote: RemoteFiles): Promise<void> {
  const files = await remote.list()
  // Files known before cannot all vanish: something else is wrong.
  if (files === null && store.entries().some(([, entry]) => entry.base)) throw new UnexpectedAnswerError('Empty')

  const present = new Map([...(files ?? [])].filter(([path]) => fileKind(path) !== null))
  const paths = new Set([...present.keys(), ...store.entries().map(([path]) => path)])
  const changed = [...paths].filter((path) => {
    const entry = store.entry(path)
    const known = entry?.conflict ? entry.conflict.theirs : entry?.base
    return (known?.sha ?? null) !== (present.get(path) ?? null)
  })

  await inGroups(changed, 6, async (path) => {
    const before = store.entry(path)?.base?.sha ?? null
    const sha = present.get(path)
    const theirs = sha === undefined ? null : await remote.read(sha)
    const entry = store.entry(path)
    // The owner solved a conflict in the meantime: leave it to the next round.
    if ((entry?.base?.sha ?? null) !== before) return
    receive(store, path, theirs)
  })
}

function receive(store: DataStore, path: string, theirs: FileVersion | null): void {
  const entry = store.entry(path)
  const forget = theirs === null ? undefined : { base: theirs }
  if (entry?.local === undefined) store.setEntry(path, forget)
  // The same change made in both places is not a conflict.
  else if (entry.local === (theirs?.text ?? null)) store.setEntry(path, forget)
  // Back to the version that my change started from.
  else if ((theirs?.sha ?? null) === (entry.base?.sha ?? null)) store.setEntry(path, { base: entry.base, local: entry.local })
  else store.setEntry(path, { base: entry.base, local: entry.local, conflict: { theirs } })
}

/** False when a file turned out to be changed on GitHub. */
async function push(store: DataStore, remote: RemoteFiles): Promise<boolean> {
  let complete = true
  // One at a time: GitHub does not allow parallel changes to a branch.
  for (const path of store.pending()) {
    const entry = store.entry(path)
    if (entry?.local === undefined || entry.conflict) continue
    const { base, local } = entry
    try {
      if (local === null) {
        if (base) await remote.delete(path, base.sha)
        sent(store, path, local, null)
      } else sent(store, path, local, { sha: await remote.write(path, local, base?.sha ?? null), text: local })
    } catch (error) {
      if (!(error instanceof ChangedElsewhereError)) throw error
      complete = false
    }
  }
  return complete
}

function sent(store: DataStore, path: string, what: string | null, base: FileVersion | null): void {
  const local = store.entry(path)?.local
  // Changed again while it was being sent: the new text still has to go.
  if (local !== undefined && local !== what) store.setEntry(path, { base, local })
  else store.setEntry(path, base ? { base } : undefined)
}
