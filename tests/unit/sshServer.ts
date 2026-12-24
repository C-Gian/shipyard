import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import ssh2 from 'ssh2'

export const newKeys = (kind: 'ed25519' | 'ecdsa' = 'ed25519') =>
  kind === 'ed25519' ? ssh2.utils.generateKeyPairSync('ed25519') : ssh2.utils.generateKeyPairSync('ecdsa', { bits: 256 })

/** The key of the server as it travels, from the private one. */
export function hostKeyOf(privateKey: string): Buffer {
  const key = ssh2.utils.parseKey(privateKey)
  if (key instanceof Error) throw key
  return key.getPublicSSH()
}

export const goodReading = {
  version: 1,
  cpu: { total: 100_000, idle: 80_000, now: 20, cores: 2 },
  memory: { total: 2_097_152, available: 1_048_576 },
  disk: { total: 41_943_040, used: 10_485_760, available: 31_457_280 },
  load: [0.1, 0.2, 0.3],
  uptime: 864_000,
  restart: false
}

/** An SSH server on this PC, as long as a test. It accepts one public key, like authorized_keys. */
export class FakeMachine {
  /** What was tried to get in, and what was asked once inside. */
  readonly tried: string[] = []
  readonly asked: string[] = []
  accepted: string | null = null
  answer = JSON.stringify(goodReading)
  port = 0
  #server: ssh2.Server
  readonly #open = new Set<ssh2.Connection>()

  constructor(public hostKeys = newKeys()) {
    this.#server = this.#create()
  }

  #create(): ssh2.Server {
    return new ssh2.Server({ hostKeys: [this.hostKeys.private] }, (client) => {
      this.#open.add(client)
      client
        .on('error', () => undefined)
        .on('close', () => this.#open.delete(client))
        .on('authentication', (attempt) => {
          this.tried.push(attempt.method)
          const known = this.accepted === null ? null : ssh2.utils.parseKey(this.accepted)
          if (attempt.method !== 'publickey' || known === null || known instanceof Error || !attempt.key.data.equals(known.getPublicSSH())) {
            attempt.reject(['publickey', 'password'])
            return
          }
          if (attempt.signature && attempt.blob && !known.verify(attempt.blob, attempt.signature, attempt.hashAlgo)) attempt.reject()
          else attempt.accept()
        })
        .on('session', (accept) => {
          const session = accept()
          session.on('pty', (_accept, reject) => {
            this.asked.push('pty')
            reject()
          })
          session.on('exec', (acceptExec, _reject, { command }) => {
            this.asked.push(command)
            const stream = acceptExec()
            stream.end(this.answer)
            stream.exit(0)
          })
        })
    })
  }

  async start(port = 0): Promise<void> {
    this.#server.listen(port, '127.0.0.1')
    await once(this.#server, 'listening')
    this.port = (this.#server.address() as AddressInfo).port
  }

  async stop(): Promise<void> {
    for (const client of this.#open) client.end()
    await new Promise<void>((resolve) => {
      this.#server.close(() => {
        resolve()
      })
    })
  }

  /** As if it had been reinstalled: same address, another key. */
  async replace(hostKeys = newKeys()): Promise<void> {
    const { port } = this
    await this.stop()
    this.hostKeys = hostKeys
    this.#server = this.#create()
    await this.start(port)
  }
}
