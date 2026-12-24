import { createHash, timingSafeEqual } from 'node:crypto'
import ssh2, { type ConnectConfig, type ServerHostKeyAlgorithm } from 'ssh2'

export interface Target {
  address: string
  port: number
  user: string
  privateKey: string
}

/** Never carries the address or the words of the server: it could end up in a log. */
export class MachineError extends Error {
  constructor(
    readonly code: 'unreachable' | 'refused' | 'invalid' | 'changed',
    /** The key shown in place of the known one. */
    readonly hostKey: Buffer | null = null
  ) {
    super(code)
  }
}

/** The way to a machine, or a fake one in the demo and in tests. */
export interface MachineLink {
  /** Asks the server who it is, and leaves before saying who we are. */
  hostKey(target: Target, signal: AbortSignal): Promise<Buffer>
  /** What the script of the machine printed. Only if the server is the known one. */
  read(target: Target, hostKey: Buffer, signal: AbortSignal): Promise<string>
}

const wholeMs = 20_000
const maxAnswer = 8192
const everyHostKey: ServerHostKeyAlgorithm[] = [
  'ssh-ed25519',
  'ecdsa-sha2-nistp256',
  'ecdsa-sha2-nistp384',
  'ecdsa-sha2-nistp521',
  'rsa-sha2-512',
  'rsa-sha2-256'
]

/** As `ssh-keygen -l` writes it. */
export function fingerprint(hostKey: Buffer): string {
  return `SHA256:${createHash('sha256').update(hostKey).digest('base64').replace(/=+$/, '')}`
}

const sameKey = (a: Buffer, b: Buffer): boolean => a.length === b.length && timingSafeEqual(a, b)

/** A server has several keys: asks for the kind that was confirmed, never for another. */
function kindOf(hostKey: Buffer): ServerHostKeyAlgorithm[] {
  const kind = hostKey.subarray(4, 4 + hostKey.readUInt32BE(0)).toString('latin1')
  if (kind === 'ssh-rsa') return ['rsa-sha2-512', 'rsa-sha2-256']
  return everyHostKey.filter((each) => each === kind)
}

function configOf(target: Target, serverHostKey: ServerHostKeyAlgorithm[]): ConnectConfig {
  return {
    host: target.address,
    port: target.port,
    username: target.user,
    privateKey: target.privateKey,
    // Only the key of this PC: no password, no agent, no other key.
    authHandler: ['publickey'],
    algorithms: { serverHostKey },
    readyTimeout: 10_000
  }
}

export const sshLink: MachineLink = {
  hostKey: (target, signal) =>
    connection(signal, (client, done, fail) => {
      let shown: Buffer | null = null
      client.on('error', () => {
        if (shown) done(shown)
        else fail(new MachineError('unreachable'))
      })
      client.connect({
        ...configOf(target, everyHostKey),
        hostVerifier: (key: Buffer) => {
          shown = key
          // Refused on purpose: here it is only read.
          return false
        }
      })
    }),

  read: (target, hostKey, signal) =>
    connection(signal, (client, done, fail) => {
      let changed: MachineError | null = null
      client.on('error', (error) => {
        if (changed) fail(changed)
        else if (error.level === 'client-authentication') fail(new MachineError('refused'))
        // The kind of key that was confirmed is gone.
        else if (error.level === 'handshake' && /host key/i.test(error.message)) fail(new MachineError('changed'))
        else fail(new MachineError('unreachable'))
      })
      client.on('ready', () => {
        // The machine ignores these words: the key always starts its one script.
        client.exec('read', (error, stream) => {
          if (error) {
            fail(new MachineError('refused'))
            return
          }
          const chunks: Buffer[] = []
          let size = 0
          stream.on('data', (chunk: Buffer) => {
            size += chunk.length
            if (size > maxAnswer) fail(new MachineError('invalid'))
            else chunks.push(chunk)
          })
          stream.stderr.resume()
          stream.on('close', () => {
            done(Buffer.concat(chunks).toString('utf8'))
          })
        })
      })
      client.connect({
        ...configOf(target, kindOf(hostKey)),
        hostVerifier: (key: Buffer) => {
          if (sameKey(key, hostKey)) return true
          changed = new MachineError('changed', key)
          return false
        }
      })
    })
}

/** One connection for one question, always closed at the end. */
async function connection<T>(
  signal: AbortSignal,
  start: (client: ssh2.Client, done: (value: T) => void, fail: (error: MachineError) => void) => void
): Promise<T> {
  const client = new ssh2.Client()
  let stop = (): void => undefined
  const timer = setTimeout(() => {
    stop()
  }, wholeMs)
  try {
    return await new Promise<T>((resolve, reject) => {
      stop = () => {
        reject(new MachineError('unreachable'))
      }
      if (signal.aborted) stop()
      signal.addEventListener('abort', stop)
      client.on('close', () => {
        stop()
      })
      start(client, resolve, reject)
    })
  } catch (error) {
    throw error instanceof MachineError ? error : new MachineError('unreachable')
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', stop)
    // An error that arrives late must not stop the app.
    client.on('error', () => undefined)
    client.destroy()
  }
}
