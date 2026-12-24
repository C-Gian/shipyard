// The commands that the owner runs once on the machine. Shipyard only shows them.

const home = '/var/lib/shipyard-monitor'
const tool = '/usr/local/lib/shipyard-monitor'

/** The only thing that the key can start. It takes no input, writes nothing and answers in JSON. */
export const readScript = String.raw`#!/bin/sh
# Shipyard: prints how this machine is doing. It reads only, and takes no input.
PATH=/usr/bin:/bin; LC_ALL=C; export PATH LC_ALL
cpu() { awk '/^cpu / { for (i = 2; i <= 9; i++) t += $i; printf "%.0f %.0f", t, $5 + $6 }' /proc/stat; }
before=$(cpu); sleep 1; after=$(cpu)
now=$(echo "$before $after" | awk '{ t = $3 - $1; p = t > 0 ? 100 * (1 - ($4 - $2) / t) : 0; if (p < 0) p = 0; if (p > 100) p = 100; printf "%.1f", p }')
memory=$(awk '/^MemTotal:/ { t = $2 } /^MemAvailable:/ { a = $2 } END { printf "{\"total\":%.0f,\"available\":%.0f}", t, a }' /proc/meminfo)
disk=$(df -Pk / | awk 'NR == 2 { printf "{\"total\":%.0f,\"used\":%.0f,\"available\":%.0f}", $(NF - 4), $(NF - 3), $(NF - 2) }')
load=$(awk '{ printf "[%s,%s,%s]", $1, $2, $3 }' /proc/loadavg)
uptime=$(awk '{ printf "%.0f", $1 }' /proc/uptime)
restart=false; if [ -e /run/reboot-required ]; then restart=true; fi
printf '{"version":1,"cpu":{"total":%s,"idle":%s,"now":%s,"cores":%s},"memory":%s,"disk":%s,"load":%s,"uptime":%s,"restart":%s}\n' "${'$'}{after% *}" "${'$'}{after#* }" "$now" "$(nproc)" "$memory" "$disk" "$load" "$uptime" "$restart"`

export const installSteps = [
  'start',
  'names',
  'guard',
  'user',
  'folders',
  'script',
  'scriptOwner',
  'key',
  'keyOwner',
  'try',
  'fingerprints',
  'end'
] as const
export const uninstallSteps = ['start', 'names', 'removeUser', 'removeFiles', 'end'] as const

export interface CommandPart<Step extends string> {
  step: Step
  code: string
}

/** Can be run again: it repairs what is there, and adds the key of another PC beside the others. */
export function installCommand(user: string, publicKey: string): CommandPart<(typeof installSteps)[number]>[] {
  const code: Record<(typeof installSteps)[number], string> = {
    start: `sudo bash <<'SHIPYARD'`,
    names: `set -eu\nuser='${user}'\nkey='${publicKey}'\nhome=${home}\ntool=${tool}`,
    guard: `if id "$user" >/dev/null 2>&1 && [ "$(getent passwd "$user" | cut -d: -f6)" != "$home" ]; then
  echo "The user $user already exists and is not Shipyard's. Nothing was changed." >&2; exit 1
fi`,
    user: `id "$user" >/dev/null 2>&1 || useradd --system --user-group --no-create-home --home-dir "$home" --shell /bin/sh --password '*' "$user"`,
    folders: `install -d -o root -g root -m 755 "$tool" "$home" "$home/.ssh"`,
    script: `cat > "$tool/read.new" <<'READ'\n${readScript}\nREAD`,
    scriptOwner: `chown root:root "$tool/read.new"\nchmod 755 "$tool/read.new"\nmv "$tool/read.new" "$tool/read"`,
    key: `keys="$home/.ssh/authorized_keys"
touch "$keys"
grep -vF "$key" "$keys" > "$keys.new" || true
echo "restrict,command=\\"$tool/read\\" $key" >> "$keys.new"`,
    keyOwner: `chown root:root "$keys.new"\nchmod 644 "$keys.new"\nmv "$keys.new" "$keys"`,
    try: `runuser -u "$user" -- "$tool/read" </dev/null`,
    fingerprints: `for file in /etc/ssh/ssh_host_*_key.pub; do ssh-keygen -lf "$file"; done`,
    end: 'SHIPYARD'
  }
  return installSteps.map((step) => ({ step, code: code[step] }))
}

/** Takes away everything the other one added, for every PC. */
export function uninstallCommand(user: string): CommandPart<(typeof uninstallSteps)[number]>[] {
  const code: Record<(typeof uninstallSteps)[number], string> = {
    start: `sudo bash <<'SHIPYARD'`,
    names: `user='${user}'\nhome=${home}\ntool=${tool}`,
    removeUser: `if [ "$(getent passwd "$user" | cut -d: -f6)" = "$home" ]; then
  pkill -KILL -u "$user" || true
  userdel "$user"
fi`,
    removeFiles: `rm -rf "$home" "$tool"`,
    end: 'SHIPYARD'
  }
  return uninstallSteps.map((step) => ({ step, code: code[step] }))
}

export const commandText = (parts: readonly CommandPart<string>[]): string => `${parts.map(({ code }) => code).join('\n')}\n`
