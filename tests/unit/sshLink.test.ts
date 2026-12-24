import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { fingerprint, MachineError, sshLink, type Target } from '../../src/main/machines/sshLink'
import { FakeMachine, hostKeyOf, newKeys } from './sshServer'

const mine = newKeys()
const never = new AbortController().signal
let machine: FakeMachine
let target: Target
let known: Buffer
beforeEach(async () => {
  machine = new FakeMachine()
  machine.accepted = mine.public
  await machine.start()
  target = { address: '127.0.0.1', port: machine.port, user: 'shipyard', privateKey: mine.private }
  known = hostKeyOf(machine.hostKeys.private)
})
afterEach(() => machine.stop())

const failure = async (work: Promise<unknown>): Promise<string> => {
  const error = await work.catch((reason: unknown) => reason)
  if (!(error instanceof MachineError)) throw new Error('It did not fail as expected')
  // Nothing about the machine may end up in a log.
  expect(`${error.message} ${error.stack ?? ''}`).not.toContain('127.0.0.1')
  return error.code
}

describe('the SSH connection', () => {
  it('shows the key of the server without trying to get in', async () => {
    const key = await sshLink.hostKey(target, never)
    expect(key.equals(known)).toBe(true)
    expect(fingerprint(key)).toMatch(/^SHA256:[A-Za-z0-9+/]{43}$/)
    expect(machine.tried).toEqual([])
  })

  it('reads with its key only: no password, no terminal', async () => {
    await expect(sshLink.read(target, known, never)).resolves.toBe(machine.answer)
    expect(new Set(machine.tried)).toEqual(new Set(['publickey']))
    expect(machine.asked).toEqual(['read'])
  })

  it('stops before signing in when the key of the server is another one, of the same kind or not', async () => {
    await machine.replace()
    expect(await failure(sshLink.read(target, known, never))).toBe('changed')
    await machine.replace(newKeys('ecdsa'))
    expect(await failure(sshLink.read(target, known, never))).toBe('changed')
    expect(machine.tried).toEqual([])
  })

  it('says when its key is refused, and tries nothing else', async () => {
    machine.accepted = newKeys().public
    expect(await failure(sshLink.read(target, known, never))).toBe('refused')
    expect(machine.tried).not.toContain('password')
    expect(machine.tried).not.toContain('keyboard-interactive')
  })

  it('refuses an answer that is too long', async () => {
    machine.answer = 'x'.repeat(200_000)
    expect(await failure(sshLink.read(target, known, never))).toBe('invalid')
  })

  it('says when nobody answers, or when Shipyard is closing', async () => {
    const closing = new AbortController()
    closing.abort()
    expect(await failure(sshLink.read(target, known, closing.signal))).toBe('unreachable')
    expect(await failure(sshLink.read({ ...target, port: 1 }, known, never))).toBe('unreachable')
    expect(await failure(sshLink.hostKey({ ...target, port: 1 }, never))).toBe('unreachable')
  })
})
