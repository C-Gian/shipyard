# Shipyard

A Windows 10 and 11 desktop dashboard that shows personal software projects at a glance: what they are, how far along they are, whether the online ones are alive and what they cost.

![Home: a project that is down, with its response time](docs/screenshots/home.png)

<sub>Every name, number and address in the pictures is invented.</sub>

- **Projects** by status, with type and health readable at a glance, search and Markdown notes. A name is enough to start; the GitHub repository is an optional link.
- **Health** of what is online: response time every minute while Shipyard is open, [Healthchecks.io](https://healthchecks.io) for bots, and optionally [UptimeRobot](https://uptimerobot.com) for the 30-day history.
- **Costs and credit:** what each project costs, the next renewals, and a warning before the prepaid credit is not enough.
- **Machines:** memory, disk, processor and load of the Linux VPS under a project, with a warning before they run out. Read only, and optional.
- **Two PCs:** your data lives in a private GitHub repository of yours. It works offline, and nothing is overwritten silently.
- English and Italian. No account, no telemetry.

![Credit: the balance after each renewal, and the first one it does not cover](docs/screenshots/credit.png)

It reads and shows: it never commits to your projects, and enters a server only to read how it is doing, if you want it to. The details are in [the specification](docs/SPEC.md).

## Try it

Install it and choose **Try demo mode** on the first screen: invented projects, no token and no network.

## Installation

1. Download `Shipyard-Setup-x.y.z.exe` from the [latest release](https://github.com/C-Gian/shipyard/releases/latest).
2. Open it. Windows may show **"Windows protected your PC"**: choose **More info**, then **Run anyway**.
3. Shipyard installs for your user only, without administrator rights, and opens.

### Why Windows shows that warning

Shipyard has no digital signature: a certificate that Windows recognises costs money every year. Without one, Windows cannot tell who made the program and warns about every file that few people have downloaded. The warning does not mean that something was found.

Install Shipyard only from this repository's Releases page. The installer is built there by [GitHub Actions](.github/workflows/release.yml) from the public code, never on someone's PC.

### Updates

Settings > Updates > **Check for updates**. Shipyard downloads the new version from this repository's Releases and installs it when you choose **Restart to update**. Your data stays where it is.

If you use Shipyard on two PCs, **update both**. Version 0.10 keeps costs inside projects: an older version shows those projects as "newer" and does not touch them.

## Connect your data

All of this can wait: demo mode and projects written by hand work without it.

1. **Create a private repository** on GitHub for the data, for example `shipyard-data`. It can be empty. Shipyard refuses a public one.
2. **Create the data token.** GitHub > Settings > Developer settings > Personal access tokens > Fine-grained tokens > Generate new token. Under *Repository access* choose *Only select repositories* and that repository. Under *Permissions* add **Contents: Read and write**. *Metadata: Read-only* is added by itself.
3. Optional: **create the reading token** in the same way, with **Contents: Read-only** on the repositories whose latest release you want to see.
4. In Shipyard, paste them on the first screen, or later in **Settings > Connections**.
5. Optional: in Healthchecks.io, *Project settings > API access*, create the **read-only** key. In UptimeRobot, *Integrations & API*, create the **read-only** key.

Tokens are encrypted with your Windows account, stay on that PC and are never shown again. On a second PC, create new ones.

### Watch a machine

For projects on a Linux VPS. Made for Ubuntu 24.04.

1. In **Edit project > Machine** choose *A new one* and give it a name. Other projects on the same VPS then choose that name.
2. The **Machine** view guides you step by step: you copy each command into PowerShell, and it says what you should see. You need the `ssh user@address` you already use, and a user with sudo.
3. Compare the fingerprint, or paste the result and let Shipyard compare it.

Shipyard never runs a command for you, and never signs in with your user. If the machine refuses its key, it stops trying until you press **Try again**, and shows what to check.

The command creates a user without password or sudo, and a key that can only start one script that reads. It cannot open a terminal, run other commands, copy files or open tunnels: [these tests](tests/linux/machine.test.ts) try it on a real Ubuntu at every change. **Undo everything**, in the same view, shows the command that takes it all away.

Each PC has its own key: on the second one, repeat steps 2 and 3.

### Where things are

| What | Where |
|---|---|
| Projects, costs, credit | Your private repository, one JSON file each |
| Copy for working offline, history, encrypted tokens, encrypted address and key of the machines | `%APPDATA%\Shipyard` on each PC |

## Development

You need [Node.js](https://nodejs.org) 24 or later, and Git.

```
npm install
npm run dev
```

`npm install` also turns on the check that stops a commit containing secrets, or made with a personal email address. `npm run check` runs every check, `npm run dist` builds the installer in `release/`.

The [Geist](https://github.com/vercel/geist-font) typeface is included under the [SIL Open Font License](src/renderer/src/assets/fonts/Geist-OFL.txt).
