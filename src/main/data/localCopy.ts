import { existsSync, renameSync } from 'node:fs'
import { join } from 'node:path'
import { z } from 'zod'
import { DataStore, type Entry } from './dataStore'
import { readJson, writeJson } from './jsonFile'

const versionSchema = z.object({ sha: z.string(), text: z.string() })
const copySchema = z.object({
  format: z.literal(1),
  entries: z.array(
    z.tuple([
      z.string(),
      z.object({
        base: versionSchema.nullable(),
        local: z.string().nullable().optional(),
        conflict: z.object({ theirs: versionSchema.nullable() }).optional(),
        automatic: z.literal(true).optional()
      })
    ])
  )
})

/**
 * The copy of the data on this PC: Shipyard opens at once, even offline.
 * Every data repository has its own. Without one, projects wait in "local".
 */
export function openLocalCopy(folder: string, repository: string | null, onChange: () => void): DataStore {
  const name = repository === null ? 'local' : repository.toLowerCase().replace('/', '--')
  const path = join(folder, 'data', `${name}.json`)
  const saved = copySchema.safeParse(readJson(path))
  // Keep what cannot be read: it may hold changes that were never sent.
  if (!saved.success && existsSync(path)) renameSync(path, `${path}.unreadable-${Date.now()}`)

  let saving = false
  const store: DataStore = new DataStore(saved.success ? (saved.data.entries as [string, Entry][]) : [], () => {
    onChange()
    if (saving) return
    saving = true
    // Many changes in a row become one writing.
    queueMicrotask(() => {
      saving = false
      writeJson(path, { format: 1, entries: store.entries() })
    })
  })
  return store
}

/** Brings projects written before connecting into the chosen repository. */
export function moveInto(from: DataStore, to: DataStore): void {
  for (const [path, { local }] of from.entries()) {
    if (typeof local === 'string') {
      const existing = to.entry(path)
      if (!existing) to.setEntry(path, { base: null, local })
      else if (to.text(path) !== local && !existing.conflict)
        to.setEntry(path, { base: existing.base, local, conflict: { theirs: existing.base } })
    }
    from.setEntry(path, undefined)
  }
}
