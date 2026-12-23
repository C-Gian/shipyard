import { join } from 'node:path'
import { z } from 'zod'
import { idSchema, repositoryNameSchema } from '../shared/model'
import { readJson, writeJson } from './data/jsonFile'

const schema = z.object({
  language: z.enum(['en', 'it']).catch('en'),
  demo: z.boolean().catch(false),
  setupDone: z.boolean().catch(false),
  lastProjectId: idSchema.nullable().catch(null),
  /** Each PC is connected on its own. */
  dataRepository: repositoryNameSchema.nullable().catch(null)
})
export type LocalPreferences = z.infer<typeof schema>

/** Choices that belong to this PC only. The shared ones are in the data repository. */
export class Preferences {
  readonly #path: string
  #value: LocalPreferences

  constructor(folder: string) {
    this.#path = join(folder, 'preferences.json')
    const saved = readJson(this.#path)
    this.#value = schema.parse(typeof saved === 'object' && saved !== null ? saved : {})
  }

  get value(): Readonly<LocalPreferences> {
    return this.#value
  }

  update(change: Partial<LocalPreferences>): void {
    this.#value = { ...this.#value, ...change }
    writeJson(this.#path, this.#value)
  }
}
