import { randomBytes } from 'node:crypto'
import { join } from 'node:path'
import ssh2 from 'ssh2'
import { z } from 'zod'
import { machineAddressSchema, machinePortSchema, machineUserSchema } from '../../shared/machine'
import { idSchema } from '../../shared/model'
import { readJson, writeJson } from '../data/jsonFile'
import { NoEncryptionError, type Encryption } from '../secrets'

const savedMachineSchema = z.object({
  address: machineAddressSchema,
  port: machinePortSchema,
  user: machineUserSchema,
  /** The key of the server that the owner confirmed. */
  hostKey: z.base64().nullable()
})
export type SavedMachine = z.infer<typeof savedMachineSchema>

const contentSchema = z.object({
  key: z.object({ private: z.string(), public: z.string() }).nullable(),
  machines: z.record(idSchema, savedMachineSchema)
})
type Content = z.infer<typeof contentSchema>
const fileSchema = z.object({ encrypted: z.base64() })

/**
 * How this PC reaches the machines: its own SSH key, addresses and users. One encrypted
 * file that never leaves this PC. Without a folder everything stays in memory, for the demo.
 */
export class MachineVault {
  readonly #path: string | null
  #content: Content

  constructor(
    folder: string | null,
    private readonly encryption: Encryption | null,
    content: Content = { key: null, machines: {} }
  ) {
    this.#content = content
    this.#path = folder === null ? null : join(folder, 'machines.json')
  }

  async open(): Promise<void> {
    if (this.#path === null || !this.encryption) return
    const saved = fileSchema.safeParse(readJson(this.#path))
    if (!saved.success) return
    try {
      const { result } = await this.encryption.decryptStringAsync(Buffer.from(saved.data.encrypted, 'base64'))
      const content = contentSchema.safeParse(JSON.parse(result))
      if (content.success) this.#content = content.data
    } catch {
      // Of another account or PC: the machines have to be connected again.
    }
  }

  get(id: string): SavedMachine | null {
    return this.#content.machines[id] ?? null
  }

  get publicKey(): string | null {
    return this.#content.key?.public ?? null
  }

  get privateKey(): string | null {
    return this.#content.key?.private ?? null
  }

  /** The first time it also makes the key of this PC. It never looks for other SSH keys. */
  async save(id: string, machine: SavedMachine): Promise<void> {
    const key = this.#content.key ?? newKey()
    await this.#write({ key, machines: { ...this.#content.machines, [id]: machine } })
  }

  async forget(id: string): Promise<void> {
    if (!this.get(id)) return
    const machines = Object.fromEntries(Object.entries(this.#content.machines).filter(([each]) => each !== id))
    await this.#write({ ...this.#content, machines })
  }

  async #write(content: Content): Promise<void> {
    if (this.#path !== null && this.encryption) {
      if (!(await this.encryption.isAsyncEncryptionAvailable().catch(() => false))) throw new NoEncryptionError()
      let encrypted
      try {
        encrypted = await this.encryption.encryptStringAsync(JSON.stringify(content))
      } catch {
        throw new NoEncryptionError()
      }
      writeJson(this.#path, { encrypted: encrypted.toString('base64') })
    }
    this.#content = content
  }
}

function newKey(): { private: string; public: string } {
  // The name says nothing about the PC: it only tells two keys apart on the machine.
  const comment = `shipyard-${randomBytes(3).toString('hex')}`
  const pair = ssh2.utils.generateKeyPairSync('ed25519', { comment })
  return { private: pair.private, public: pair.public.trim() }
}
