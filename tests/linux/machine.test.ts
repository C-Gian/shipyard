import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { connect } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { fingerprint, sshLink, type Target } from '../../src/main/machines/sshLink'
import { machineReadingSchema } from '../../src/shared/machine'
import { commandText, guideCommand, installCommand, removedLine, uninstallCommand } from '../../src/shared/machineSetup'
import { newKeys } from '../unit/sshServer'

// It creates a user and needs sudo: never on a computer that somebody uses.
if (process.env['THROWAWAY_MACHINE'] !== 'yes') throw new Error('Only on a throwaway Ubuntu')

const user = 'shipyard'
const firstPc = newKeys()
const secondPc = newKeys()
const publicKey = (keys: typeof firstPc, name: string): string => `${keys.public.trim()} ${name}`
const never = new AbortController().signal
const folder = mkdtempSync(join(tmpdir(), 'shipyard-proof-'))
const keyFile = join(folder, 'key')
writeFileSync(keyFile, firstPc.private, { mode: 0o600 })

const shell = (command: string): { status: number | null; stdout: string; stderr: string } => {
  const result = spawnSync('bash', ['-c', command], { encoding: 'utf8', timeout: 15_000 })
  // A command that hangs is a failure, never an answer.
  if (result.error) throw new Error(`${result.error.message}\n${command.slice(0, 200)}\n${result.stdout}\n${result.stderr}`)
  return result
}
const install = (keys = firstPc, name = 'first') => shell(commandText(installCommand(user, publicKey(keys, name))))
const uninstall = () => shell(commandText(uninstallCommand(user)))

/** The real OpenSSH client, with the key of Shipyard. */
const ssh = (options: string[], words: string[] = [], input = ''): { status: number | null; stdout: string; stderr: string } =>
  spawnSync(
    'ssh',
    // The first value of an option wins.
    [...options, '-i', keyFile, '-F', '/dev/null', '-o', 'IdentitiesOnly=yes', '-o', 'IdentityAgent=none', '-o', 'BatchMode=yes',
      '-o', 'StrictHostKeyChecking=no', '-o', `UserKnownHostsFile=${join(folder, 'known')}`, '-o', 'LogLevel=ERROR',
      `${user}@127.0.0.1`, ...words],
    { encoding: 'utf8', input, timeout: 20_000 }
  )
const isReading = (text: string): boolean => {
  const line = text.trim()
  return !line.includes('\n') && machineReadingSchema.safeParse(JSON.parse(line)).success
}
/** Everything that the command must not touch. */
const settings = (): string =>
  shell(
    `sudo sh -c 'sha256sum /etc/ssh/sshd_config /etc/ssh/sshd_config.d/* /etc/sudoers /etc/sudoers.d/* /etc/group; ` +
      `ufw status; iptables-save | grep -v "^[#:]"; systemctl list-unit-files --no-legend | sort | sha256sum'`
  ).stdout.replace(/^\S+ {2}\/etc\/group$/m, '')
const target: Target = { address: '127.0.0.1', port: 22, user, privateKey: firstPc.private }

let before: string
beforeAll(() => {
  before = settings()
  const { status, stdout, stderr } = install()
  expect(status, stderr).toBe(0)
  expect(stdout).toContain('{"version":1,')
  expect(stdout).toContain('SHA256:')
})

describe('the key of Shipyard on a real Ubuntu', () => {
  it('reads the machine, with the code of the app', async () => {
    const hostKey = await sshLink.hostKey(target, never)
    // What the app shows is among what the command printed.
    expect(install().stdout).toContain(fingerprint(hostKey))
    const reading = machineReadingSchema.parse(JSON.parse(await sshLink.read(target, hostKey, never)))
    const total = Number(/MemTotal:\s+(\d+)/.exec(shell('cat /proc/meminfo').stdout)?.[1])
    expect(reading.memory.total).toBe(total)
    expect(reading.cpu.cores).toBe(Number(shell('nproc').stdout))
    expect(reading.disk.used).toBeGreaterThan(0)
    expect(Math.abs(reading.uptime - Number(shell('cut -d. -f1 /proc/uptime').stdout))).toBeLessThan(10)
    expect(reading.restart).toBe(shell('test -e /run/reboot-required').status === 0)
  })

  it('cannot open a terminal', () => {
    const { stdout, stderr } = ssh(['-tt', '-o', 'LogLevel=INFO'], [], 'id; echo HACKED\nexit\n')
    expect(stderr).toMatch(/PTY allocation request failed/)
    expect(stdout).not.toMatch(/uid=|HACKED/)
    expect(stdout.trim() === '' || isReading(stdout)).toBe(true)
    // Nor a shell without a terminal.
    expect(isReading(ssh(['-T'], [], 'id; echo HACKED\nexit\n').stdout)).toBe(true)
  })

  it.each([
    ['another command', ['id']],
    ['a shell', ['/bin/sh', '-i']],
    ['two commands', ['read;', 'touch', '/tmp/shipyard-was-here']],
    ['a copy of a file', ['cat', '/etc/passwd']]
  ])('cannot run %s: the answer is always the reading', (_name, words) => {
    const { stdout } = ssh([], words, 'id\ntouch /tmp/shipyard-was-here\n')
    expect(isReading(stdout)).toBe(true)
    expect(shell('test -e /tmp/shipyard-was-here').status).not.toBe(0)
  })

  it('cannot copy files with SFTP', () => {
    const { status, stdout } = spawnSync(
      'sftp',
      ['-i', keyFile, '-F', '/dev/null', '-o', 'IdentitiesOnly=yes', '-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=no',
        '-o', `UserKnownHostsFile=${join(folder, 'known')}`, `${user}@127.0.0.1`],
      { encoding: 'utf8', input: 'ls /\n', timeout: 20_000 }
    )
    expect(status).not.toBe(0)
    expect(stdout).not.toContain('etc')
  })

  it('cannot open a tunnel, in either direction', async () => {
    // Local: the port opens here, but the machine refuses to go further.
    const local = shell(
      `ssh -i ${keyFile} -F /dev/null -o IdentitiesOnly=yes -o BatchMode=yes -o StrictHostKeyChecking=no ` +
        `-o UserKnownHostsFile=${join(folder, 'known')} -W 127.0.0.1:22 ${user}@127.0.0.1 </dev/null`
    )
    expect(local.status).not.toBe(0)
    expect(local.stdout).not.toContain('SSH-2.0')
    // Remote: a port on the machine.
    const remote = ssh(['-N', '-o', 'ExitOnForwardFailure=yes', '-R', '18022:127.0.0.1:22'])
    expect(remote.status).not.toBe(0)
    const open = await new Promise<boolean>((resolve) => {
      const socket = connect(18022, '127.0.0.1')
      socket.on('connect', () => { socket.destroy(); resolve(true) }).on('error', () => { resolve(false) })
    })
    expect(open).toBe(false)
  })

  it('belongs to a user without sudo, without a password, and that can change nothing', () => {
    expect(shell(`id -nG ${user}`).stdout.trim()).toBe(user)
    expect(shell(`sudo -l -U ${user}`).stdout).toContain('not allowed to run sudo')
    expect(shell(`sudo passwd -S ${user}`).stdout).not.toMatch(new RegExp(`^${user} P `))
    for (const path of ['/usr/local/lib/shipyard-monitor', '/usr/local/lib/shipyard-monitor/read', '/var/lib/shipyard-monitor',
      '/var/lib/shipyard-monitor/.ssh', '/var/lib/shipyard-monitor/.ssh/authorized_keys']) {
      expect(shell(`stat -c %U:%G ${path}`).stdout.trim()).toBe('root:root')
      expect(shell(`sudo runuser -u ${user} -- test -w ${path}`).status).not.toBe(0)
    }
  })
})

describe('when the SSH settings let in only some users', () => {
  const rule = '/etc/ssh/sshd_config.d/99-shipyard-test.conf'
  const allow = (users: string) => shell(`echo 'AllowUsers ${users}' | sudo tee ${rule} && sudo sshd -t && sudo systemctl restart ssh`)
  const setup = { address: '127.0.0.1', port: 22, user, publicKey: '', owner: 'sailor' }
  // What the owner runs over ssh, without the ssh.
  const check = /"(.+)"$/.exec(guideCommand('allowed', setup) ?? '')?.[1] ?? 'false'
  afterAll(() => {
    shell(`sudo rm -f ${rule} && sudo systemctl restart ssh`)
  })

  it('the key is refused, the check says why, and the key works once the user is there', async () => {
    const hostKey = await sshLink.hostKey(target, never)
    expect(shell(check).stdout).not.toContain('AllowUsers')
    expect(allow('sailor').status).toBe(0)
    await expect(sshLink.read(target, hostKey, never)).rejects.toMatchObject({ code: 'refused' })
    expect(shell(check).stdout).toContain(`${rule}:AllowUsers sailor`)
    expect(allow(`sailor ${user}`).status).toBe(0)
    expect(isReading(await sshLink.read(target, hostKey, never))).toBe(true)
  })
})

/** Pasted in a real terminal, as the guide asks: the shell reads the keys one by one. Gives the lines on screen. */
const paste = (text: string): string[] =>
  spawnSync('script', ['-qec', 'bash --norc -i', '/dev/null'], {
    encoding: 'utf8',
    input: `${text}exit\n`,
    timeout: 20_000,
    env: { ...process.env, TERM: 'xterm' }
  })
    // Marks that a terminal hides: they say when a paste may begin and end.
    .stdout.replaceAll('\u001b[?2004l', '')
    .replaceAll('\u001b[?2004h', '')
    .split(/[\r\n]+/)

describe('the command', () => {
  it('works pasted in a terminal, for installing and for undoing', () => {
    expect(paste(commandText(uninstallCommand(user)))).toContain(removedLine)
    expect(shell(`id ${user}`).status).not.toBe(0)
    const lines = paste(commandText(installCommand(user, publicKey(firstPc, 'first'))))
    expect(lines.filter((line) => line.startsWith('{"version":1,') && isReading(line))).toHaveLength(1)
    expect(lines.filter((line) => /^\d+ SHA256:\S{43} /.test(line)).length).toBeGreaterThan(0)
    expect(isReading(ssh([]).stdout)).toBe(true)
  })

  it('can run again, and another PC adds its key beside the first', async () => {
    expect(install().status).toBe(0)
    expect(install(secondPc, 'second').status).toBe(0)
    const keys = shell('cat /var/lib/shipyard-monitor/.ssh/authorized_keys').stdout.trim().split('\n')
    expect(keys).toHaveLength(2)
    for (const line of keys) expect(line).toMatch(/^restrict,command="\/usr\/local\/lib\/shipyard-monitor\/read" ssh-ed25519 /)
    const hostKey = await sshLink.hostKey(target, never)
    for (const { private: privateKey } of [firstPc, secondPc])
      expect(isReading(await sshLink.read({ ...target, privateKey }, hostKey, never))).toBe(true)
  })

  it('changes neither SSH settings, sudo, firewall nor services', () => {
    expect(settings()).toBe(before)
  })

  it('leaves a user of somebody else alone', () => {
    // Without --create-home: on GitHub the model folder it copies is huge.
    expect(shell('sudo useradd --home-dir /srv/someone someone && sudo mkdir /srv/someone').status).toBe(0)
    const { status, stderr } = shell(commandText(installCommand('someone', publicKey(firstPc, 'first'))))
    expect(status).not.toBe(0)
    expect(stderr).toContain('Nothing was changed')
    shell(commandText(uninstallCommand('someone')))
    expect(shell('id someone && test -d /srv/someone').status).toBe(0)
    // That undo also took the shared folders away: put them back for the last test.
    expect(install().status).toBe(0)
  })

  it('can be undone, twice, and then the key opens nothing', () => {
    for (let time = 0; time < 2; time++) expect(uninstall()).toMatchObject({ status: 0, stdout: `${removedLine}\n` })
    expect(shell(`id ${user}`).status).not.toBe(0)
    for (const path of ['/usr/local/lib/shipyard-monitor', '/var/lib/shipyard-monitor'])
      expect(shell(`test -e ${path}`).status).not.toBe(0)
    expect(ssh([], ['id']).stdout).toBe('')
    expect(settings()).toBe(before)
  })
})
