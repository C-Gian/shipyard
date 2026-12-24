import { spawnSync } from 'node:child_process'
import { mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { commandSchema } from '../../src/shared/commands'
import {
  machineAddressSchema,
  machineAlerts,
  machineId,
  machineNameSchema,
  machineReadingSchema,
  machineGuideSchema,
  machineUserSchema,
  ownerUserSchema,
  type MachineReading
} from '../../src/shared/machine'
import { commandText, findFingerprint, guideCommand, installCommand, readScript, uninstallCommand } from '../../src/shared/machineSetup'
import { goodReading } from './sshServer'

const reading = (available: number, used: number): MachineReading =>
  machineReadingSchema.parse({
    ...goodReading,
    memory: { total: 1000, available },
    disk: { total: 1000, used, available: 1000 - used }
  })
const words = (each: MachineReading, busy = false) => machineAlerts(each, busy).map(({ what, level }) => `${what} ${level}`)

describe('the warnings of a machine', () => {
  it('follow the limits of the owner', () => {
    expect(words(reading(500, 500))).toEqual([])
    expect(words(reading(150, 799))).toEqual([])
    expect(words(reading(149, 800))).toEqual(['memory amber', 'disk amber'])
    expect(words(reading(70, 899))).toEqual(['memory amber', 'disk amber'])
    expect(words(reading(69, 900))).toEqual(['memory red', 'disk red'])
    // The worst first.
    expect(words(reading(149, 900))).toEqual(['disk red', 'memory amber'])
    expect(words(reading(500, 500), true)).toEqual(['processor amber'])
  })
})

describe('what a machine answers', () => {
  it('is refused unless it is exactly what the script prints', () => {
    expect(machineReadingSchema.safeParse(goodReading).success).toBe(true)
    for (const wrong of [
      null,
      {},
      { ...goodReading, version: 2 },
      { ...goodReading, extra: 'text' },
      { ...goodReading, uptime: '864000' },
      { ...goodReading, load: [1, 2] },
      { ...goodReading, memory: { total: 0, available: 0 } },
      { ...goodReading, cpu: { ...goodReading.cpu, now: 101 } }
    ])
      expect(machineReadingSchema.safeParse(wrong).success).toBe(false)
  })
})

describe('names, addresses and users', () => {
  it('keeps addresses out of the name, which goes to GitHub', () => {
    expect(machineNameSchema.safeParse('VPS alpha').success).toBe(true)
    for (const address of ['192.0.2.10', 'vps.example.com', 'user@vps', '2001:db8::1', 'https://vps'])
      expect(machineNameSchema.safeParse(address).success).toBe(false)
    expect(machineId('VPS Alpha')).toBe(machineId('vps-alpha'))
  })

  it('accepts only an address, and a user that can do no harm in a command', () => {
    for (const good of ['vps.example.com', '192.0.2.10', '2001:db8::1', 'vps'])
      expect(machineAddressSchema.safeParse(good).success).toBe(true)
    for (const bad of ['', 'ssh vps', 'user@vps', '-oProxyCommand=x', 'https://vps.example.com', 'vps;reboot'])
      expect(machineAddressSchema.safeParse(bad).success).toBe(false)
    for (const bad of ['root', "x'; reboot #", 'Shipyard', '-x', '', 'a b', '$(id)'])
      expect(machineUserSchema.safeParse(bad).success).toBe(false)
    expect(
      commandSchema.safeParse({ type: 'machine/connect', machine: 'vps', address: 'vps', port: 22, user: 'root', owner: 'root' }).success
    ).toBe(false)
    // Root is refused for the readings, not for the owner. Nothing that could end the command.
    for (const good of ['root', 'sailor', 'Sea_captain', 'a.b-c']) expect(ownerUserSchema.safeParse(good).success).toBe(true)
    for (const bad of ['', '-oProxyCommand=x', 'a b', "a'", 'a;b', 'a@b', '$(id)', 'a"b', 'a\nb'])
      expect(ownerUserSchema.safeParse(bad).success).toBe(false)
  })
})

const bash = process.platform === 'win32' ? 'C:/Program Files/Git/bin/bash.exe' : 'bash'

describe('the commands for the machine', () => {
  const key = 'ssh-ed25519 AAAAinvented shipyard-000000'
  const install = commandText(installCommand('shipyard', key))
  const uninstall = commandText(uninstallCommand('shipyard'))

  it('limit the key to one script', () => {
    expect(install).toContain('restrict,command=\\"$tool/read\\" $key')
    expect(install).toContain(`key='${key}'`)
  })

  it('touch neither the firewall, nor the SSH settings, nor other services', () => {
    for (const text of [install, uninstall]) {
      expect(text).not.toMatch(/ufw|iptables|nft|sshd_config|systemctl|service |apt|sudoers|usermod/)
      expect(text.startsWith("sudo bash <<'SHIPYARD'\n")).toBe(true)
      expect(text.endsWith('\nSHIPYARD\n')).toBe(true)
    }
  })

  // Git Bash has enough of /proc to try the script on Windows too.
  it('contain a script that prints a good reading, and writes no file', () => {
    // In awk, a ">" inside printf writes a file instead of comparing.
    expect(readScript).not.toMatch(/printf [^;}]*[^-]>/)
    const folder = mkdtempSync(join(tmpdir(), 'shipyard-script-'))
    const { stdout, stderr } = spawnSync(bash, ['-s'], { input: readScript, encoding: 'utf8', cwd: folder })
    expect(stderr).toBe('')
    expect(machineReadingSchema.safeParse(JSON.parse(stdout)).error).toBeUndefined()
    expect(readdirSync(folder)).toEqual([])
    rmSync(folder, { recursive: true })
  })

  // The real try is on Ubuntu: tests/linux. Here, only that every line can be read.
  it.each([install, uninstall])('are written correctly', (text) => {
    const body = text.split('\n').slice(1, -2).join('\n')
    const { status, stderr } = spawnSync(bash, ['-n'], { input: body, encoding: 'utf8' })
    expect(stderr).toBe('')
    expect(status).toBe(0)
  })
})

describe('the guide', () => {
  const setup = { address: 'vps.example.com', port: 22, user: 'shipyard', publicKey: 'ssh-ed25519 AAAAinvented x', owner: 'sailor' }

  it('writes the commands for PowerShell, with the port only when it is not 22', () => {
    expect(guideCommand('login', setup)).toBe('ssh sailor@vps.example.com')
    expect(guideCommand('login', { ...setup, port: 2222 })).toBe('ssh -p 2222 sailor@vps.example.com')
    expect(guideCommand('sudo', setup)).toBe('sudo -v')
    expect(guideCommand('exit', setup)).toBe('exit')
    const check = `"sudo grep -riE '^(allow|deny)(users|groups)' /etc/ssh/sshd_config /etc/ssh/sshd_config.d/"`
    expect(guideCommand('allowed', setup)).toBe(`ssh -t sailor@vps.example.com ${check}`)
    expect(guideCommand('allowed', { ...setup, port: 2222 })).toBe(`ssh -t -p 2222 sailor@vps.example.com ${check}`)
    expect(guideCommand('login', { ...setup, owner: null })).toBeNull()
  })

  it('ends its lines with LF only, and has no tab that a terminal would complete', () => {
    for (const which of ['install', 'uninstall'] as const) expect(guideCommand(which, setup)).not.toMatch(/[\r\t]/)
  })

  it('has only its own steps', () => {
    expect(machineGuideSchema.safeParse({ which: 'install', step: 'fingerprint' }).success).toBe(true)
    expect(machineGuideSchema.safeParse({ which: 'uninstall', step: 'fingerprint' }).success).toBe(false)
  })

  it('finds the fingerprint in the pasted result, also when the terminal cut the lines', () => {
    const mine = `SHA256:${'aB3/'.repeat(10)}xyz`
    const other = `SHA256:${'Qw+7'.repeat(10)}xyz`
    const result = (...all: string[]) => `{"version":1}\r\n${all.map((each) => `256 ${each} root@vps (ED25519)`).join('\r\n')}\r\n`
    expect(findFingerprint(result(other, mine), mine)).toBe('found')
    expect(findFingerprint(result(other, `${mine.slice(0, 30)}\r\n${mine.slice(30)}`), mine)).toBe('found')
    expect(findFingerprint(result(other), mine)).toBe('different')
    expect(findFingerprint(result(`${mine.slice(0, -1)}Z`), mine)).toBe('different')
    expect(findFingerprint(result(mine.toLowerCase().replace('sha', 'SHA')), mine)).toBe('different')
    for (const nothing of ['hello', 'SHA256:short', '']) expect(findFingerprint(nothing, mine)).toBe('empty')
  })
})
