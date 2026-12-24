# Shipyard specification

A Windows 10 and 11 desktop app that shows the owner's software projects at a glance: what they are, how far along they are, whether the online ones are alive and what they cost.

It is a dashboard: it reads and shows. It does not commit or manage tasks. It enters a server only to read how the machine is doing, as described in Machine.

## Technology

Electron, TypeScript (strict), React, Vite, Tailwind, shadcn/ui, Zod, i18next, Vitest, Playwright, electron-builder (NSIS), electron-updater. Current stable versions that are compatible with each other. External APIs are used according to their official documentation.

## Look

The design in `referenceUI` is final and deliberately flat. Follow it as it is: no shadows, glow, glass or bordered cards. The only gradient is where the line breaks, and the only motion is what `DESIGN_RULES.md` lists.

## Security

The repository is public.

- No real token, IP address, username, server path, balance or project name in code, tests, commits, logs, screenshots or documentation.
- Tokens are entered in Settings and encrypted on the PC with Electron `safeStorage`. If encryption is unavailable they are not saved. The interface can never read them back in full.
- Tokens never end up in the data repository.
- Machines: see Machine, Security.
- Before the first commit: `referenceUI` checked for personal data, third-party images and archives; complete `.gitignore`; gitleaks as a pre-commit check and in GitHub Actions.
- Electron: `contextIsolation` and `sandbox` on, `nodeIntegration` off, restrictive CSP, minimal preload, IPC messages validated with Zod, external links opened in the browser and only if http/https.
- Network calls start from the main process. Markdown notes are sanitised and cannot run HTML or scripts.

## Data

Real data lives in a second, **private** GitHub repository chosen in Settings, read and written through the GitHub API. The app refuses to use it if it is public.

| File | Content |
|---|---|
| `projects/<id>.json` | name, type, status, description, repository (optional link), links, health check, version, notes, costs, name of the machine |
| `billing.json` | balance, date it refers to, VAT included or excluded, rate |
| `settings.json` | shared preferences |

- Zod validation and a schema version number. A broken file does not block the others.
- Local copy, so the app opens immediately and without network. Offline changes are sent later.
- The app is used on two PCs. If the same file changed elsewhere, show both versions and let the user choose. Never overwrite silently.
- Two separate fine-grained GitHub tokens: one read-only, for the releases of the projects, one read and write **only** on the data repository.
- Next to the notes, a reminder not to write passwords there.

### From servers to costs

Up to version 0.9 the costs were in `servers/<id>.json`, and projects pointed to a server.

- A server used by **one** project becomes a cost of that project, without asking. One used by **several** projects or by **none** stays until the owner says, in the app, which project pays for it. Until then its cost still counts in Credit.
- Nothing is lost: the whole old server is kept inside the project (`fromServers`), and its provider and panel address are added to the notes.
- An old file is deleted only after the project with its cost is on GitHub.
- The migration can run again, on one PC or on both, without making a second copy: each cost has an id that comes from its server.
- Files with costs have schema version 2. Shipyard 0.9 calls them "newer", does not show them and does not write over them. If one is replaced by an old version anyway, the costs are put back.

**Demo mode:** invented data, no token, no network call. Used to try the app, for tests and for screenshots.

## Features

### Projects

- The list shows the owner's projects, with a name chosen and changed by the owner. A GitHub repository is only an optional link of a project: there is no import, and new repositories are not announced.
- Types: Desktop app, Background app, Mobile app, Website, Bot, Other.
- Statuses: Planned, In progress, Testing, Production, Paused, Archived. The user chooses the status; it does not depend on health.
- List grouped by status on the left, detail on the right. A search finds names, types, statuses, costs and machines.
- Type, status and health of every project are readable in the list without clicking.
- **Add and Edit are the same form,** with the same fields in the same order. Edit is filled in and also has Delete, which asks for confirmation. A name is enough for an idea.
- Detail with the state of the project, its history, Markdown notes, costs and, discreetly, the link to the repository.
- Online version: latest GitHub release, or a manual value.

### Costs

- Every project has a list of costs, which may be empty: name (VPS, database, domain), amount, monthly or yearly, next renewal, "Paid from credit" (yes unless changed).
- They are added, changed and removed in the form of the project, and seen in its detail.
- A cost shared by more projects is written in only one of them. The form says so.

### Health

- **Direct check** for anything with a web address: while the app is open, every 60 seconds, with a button to repeat it now. 10 second timeout. Down only after 2 consecutive failures. Configurable Slow threshold.
- **Healthchecks.io** for bots without a web address: status and last signal received, with a read-only key.
- **UptimeRobot**, optional, for the 30-day history even while the app is closed, with a read-only key. Without data the history shows gaps, not a false "online".
- If the PC has no network, show "No connection" and the Unknown state, never everything in red.
- Always show when the last check happened.

### Machine

How the Linux VPS under a project is doing. There is no Servers section: it is the second view of the project, beside Overview.

- **Form:** an optional field "Machine", the same in Add and Edit: none, a new one, or one already used by another project, so that projects on the same VPS share it. The project keeps only the name. Something that looks like an address is refused as a name.
- **Shown:** processor, memory (the "available" value, not "free"), disk, load, time since the last restart, restart required, time of the last reading, and the last 24 hours.
- **A failed reading** says "Machine data unavailable" and leaves the last values, muted. It never says that the project is down.
- **Warnings** at the top of every page:

| | Amber | Red |
|---|---|---|
| Disk used | 80% | 90% |
| Memory available | under 15% | under 7% |
| Processor | over 90% for 5 minutes | never |
| The machine shows another key | | always |

- **How often:** every 30 seconds for the machine of the project on screen, every 5 minutes otherwise, also when the window is minimised. Never while the PC has no network.
- **A refused key** stops the automatic readings of that machine, also after a restart of the app, until the owner presses "Try again". The page says so, and offers a command that shows whether `AllowUsers` or similar rules keep the user for the readings out. The app never changes the SSH settings: it warns that doing so is delicate, and to keep a second session open.

**Security**

- SSH starts from the main process, with a key made by the app, one for each PC. It never uses a password, an SSH agent or other keys.
- Private key, address, user and the confirmed key of the server are encrypted together with `safeStorage`, on that PC only. They are never in the data repository, in the logs or in errors. The interface gets address and users only while a guide or the check for a refused key is open, to show the commands; never the private key.
- "Your SSH user", the one the owner signs in with, is kept in the same encrypted file and only used to write commands. The app never signs in with it.
- On the VPS: a user made for this, without password and sudo. Its key is limited in `authorized_keys` by `restrict` and by a forced command, which starts one script. Script, folders and list of keys belong to root.
- The first time the app shows the fingerprint of the server, before signing in, and the owner compares it. If it changes, the app stops before signing in, warns, and reads nothing until the owner confirms the new one.
- The answer is JSON, at most 8 KB, and is refused unless it has exactly the expected form.

**Installation:** a guide with one step for each screen. The owner works in PowerShell with `ssh`: every command has its own Copy, where to paste it, and what should appear.

| Step | What happens |
|---|---|
| Details | Address, port and "Your SSH user". In the advanced options the user for the readings, already `shipyard`. "Next" contacts nothing |
| 1 | `ssh user@address`, with `-p` only if the port is not 22 |
| 2 | `sudo -v` |
| 3 | The install command, with LF line endings. Its explanation, part by part, is closed in "What does this do?" |
| 4 | An example of the result, and "I see these lines" |
| 5 | The fingerprint. "It matches" connects; "It doesn't match" cancels and goes back to the details. The result can be pasted, and then the app compares |
| 6 | `exit`, and the first reading |

- The owner can go back, and finds the guide where it was left, also after a restart.
- Undoing everything uses the same guide, with four steps.
- A machine connected with 0.11.0 keeps working. "Your SSH user" is asked only when one of its commands is needed.
- The app never runs the commands. The install one is made for Ubuntu 24.04, can be repeated, adds the key of a second PC beside the first, and does not touch the firewall, the general SSH settings or other services.

### Credit

The page answers at a glance, in this order:

1. how much credit there is
2. when it will no longer be enough: "Credit runs out on 14 March: Nimbus, VPS won't renew", and how much to add
3. the next renewals by date: project, cost, amount, credit left afterwards. The first one that is not covered stands out, and is always shown
4. the monthly spending, in total and by project

Rules:

- Only costs "Paid from credit" are taken from the credit. The others count in the spending and appear among the renewals, marked as paid separately.
- Credit is a **calculated estimate**: the entered balance minus the renewals that happened after its date. Never save automatic deductions, otherwise two PCs would subtract twice.
- Amounts in integer cents. VAT is applied and rounded on each renewal when prices exclude it. A yearly cost counts for a twelfth in the monthly spending.
- A renewal remembers its original day: 29 January, 28 February, 29 March. A yearly one does the same with 29 February. The date can be corrected by hand.
- Warning **inside the app**, at the top of every other page: amber 30 days before the first uncovered renewal, red at 7. It names the project, the cost, the date and the minimum amount to add.
- "I topped up" adds the amount to the current estimate; "Correct balance" replaces it. Both record the new date.
- Tests: several costs, same day, end of month, leap year, monthly and yearly renewals, VAT, paid separately, top-up, balance already insufficient.

### App

- **Window:** opens maximised, with the Windows taskbar in sight. Restored, it is centred at 80% of the work area. Resizable down to 800×560, full screen with F11.
- **Responsive:** adapts from 800×560 to 2560×1440 and uses all the space: on a large screen the text, the columns and the number of renewals grow, also with Windows scaling at 125% and 150%. No horizontal scrolling, no cut text.
- English interface with Italian as an option. No text written directly in components.
- Start with Windows is optional and off by default. Closing the window closes the app: no tray icon and no Windows notifications.
- `.exe` installer. Updates from the public repository's GitHub Releases, without a token: Check for updates, download with progress, Restart to update.
- GitHub Actions publishes the installer and update files when a `v*` tag is pushed.
- The app is not digitally signed: the README explains the Windows warning at first installation.

## Milestones

1. **Safe base:** app that starts, protections, CLAUDE.md, automatic checks.
2. **Install and update:** nearly empty app. The 0.1.0 to 0.1.1 update is really tested before going on.
3. **Design, demo and projects:** Home, search, filters, detail and notes, with invented data.
4. **Real data:** tokens, private repository, local copy, conflicts, GitHub import.
5. **Health:** direct checks, Healthchecks.io, UptimeRobot.
6. **Servers, credit and warnings.**
7. **Finishing:** Italian, accessibility, performance, README with demo screenshots, version 1.0.0.

### A milestone is done when

- type check, lint, tests and build pass
- the screens were compared with `referenceUI` through side-by-side screenshots at 1920×1080 and 2560×1440, checked down to 800×560, and differences corrected
- gitleaks finds nothing
- the owner knows what works, what is missing and what to try

Push, tags and releases always need the owner's confirmation. Features outside this specification are proposed, not built.

## Where the design and this specification differ

The specification wins on behaviour, so these parts of `referenceUI` are not followed literally.

| Design | App |
|---|---|
| Servers page and server buttons | No Servers section. The middle stop of the line is the machine when the project has one, otherwise the Internet or Healthchecks.io |
| The time is split between server and project | One time, on the last part of the line: the only one really measured |
| "Repository" and "Server panel" beside the name | "Edit project". The repository is a small link under the costs |
| Nothing about costs in Home | Costs in the third column, under the notes |
| "Enough until 14 March" | "Credit runs out on 14 March:", with project and cost on a second line |
| Yearly domain as the only cost without a server | Every cost can be yearly, and can be paid separately: a column with a dashed outline |
| Five renewals | Five, eight from 2300 px, three up to 1100 px. The first uncovered one is always there |
| Credit warning only beside the balance | Also a sentence at the top, in the bar from 1701 px, under it on smaller windows |
| Add project beside a list of repositories, with four fields | The same form as Edit, with every field, in two columns from 1401 px |
| Minimum 1280×720 | Minimum 800×560, with smaller steps up to 1100 px |
| Settings: General, Connections, Updates | Also Data, and "Slow above" in General |
| First run: GitHub, servers, credit | Data, versions, credit |
| One GitHub token, and one for the hosting provider | Two GitHub tokens, plus Healthchecks.io and UptimeRobot keys |
| Machine: how much each project uses, and the system | Only in use and available: the reading does not look inside the projects. The notches in use are all white |
| Machine: how many months the disk will last | Not shown |
| Machine: red from 95%, processor after 10 minutes | The limits of the Machine table above |
| Machine: "No readings for 23 minutes", in red | "Machine data unavailable", not in red: it is not a project that is down |
| Machine: nothing about load, restart and time of the reading | A row under the three columns, with "Read again", then the two commands |
| While loading, "This PC: Connected" | "Checking…": it is not known yet |

## Screens missing from the design

Built with the same visual language. Their pictures, with invented data, are in `docs/screenshots`.

- Edit project, with costs and the confirmation before deleting
- The guide that connects a machine, or takes Shipyard away from it. Then a refused key and a changed one
- Which project pays for an old server
- Notes editor with the password reminder
- Healthchecks.io project: last signal instead of milliseconds
- Credit without a balance or without costs, VAT settings
- Connections, data repository, conflict between two versions, broken files
