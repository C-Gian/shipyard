# Shipyard specification

A Windows 10 and 11 desktop app that shows the owner's software projects at a glance: what they are, how far along they are, whether the online ones are alive, where they run and what they cost.

It is a dashboard: it reads and shows. It does not commit, manage tasks or access servers.

## Technology

Electron, TypeScript (strict), React, Vite, Tailwind, shadcn/ui, Zod, i18next, Vitest, Playwright, electron-builder (NSIS), electron-updater. Current stable versions that are compatible with each other. External APIs are used according to their official documentation.

## Look

The design in `referenceUI` is final and deliberately flat. Follow it as it is: no shadows, glow, glass or bordered cards. The only gradient is the fade under the chart line, and the only motion is what `DESIGN_RULES.md` lists.

## Security

The repository is public.

- No real token, IP address, username, server path, balance or project name in code, tests, commits, logs, screenshots or documentation.
- Tokens are entered in Settings and encrypted on the PC with Electron `safeStorage`. If encryption is unavailable they are not saved. The interface can never read them back in full.
- Tokens never end up in the data repository.
- Before the first commit: `referenceUI` checked for personal data, third-party images and archives; complete `.gitignore`; gitleaks as a pre-commit check and in GitHub Actions.
- Electron: `contextIsolation` and `sandbox` on, `nodeIntegration` off, restrictive CSP, minimal preload, IPC messages validated with Zod, external links opened in the browser and only if http/https.
- Network calls start from the main process. Markdown notes are sanitised and cannot run HTML or scripts.

## Data

Real data lives in a second, **private** GitHub repository chosen in Settings, read and written through the GitHub API. The app refuses to use it if it is public.

| File | Content |
|---|---|
| `projects/<id>.json` | name, type, status, description, repository (optional), links, server, health check, version, notes |
| `servers/<id>.json` | name, provider, panel link, renewal (cost, date, frequency) |
| `billing.json` | balance, date it refers to, VAT included or excluded, rate |
| `settings.json` | ignored repositories and shared preferences |

- Every renewal has a frequency, `monthly` or `yearly`, so that domains can be added in future. Domains are not in the interface for now.
- Zod validation and a schema version number. A broken file does not block the others.
- Local copy, so the app opens immediately and without network. Offline changes are sent later.
- The app is used on two PCs. If the same file changed elsewhere, show both versions and let the user choose. Never overwrite silently.
- Two separate fine-grained GitHub tokens: one read-only on all repositories, one read and write **only** on the data repository.
- Next to the notes, a reminder not to write passwords there.

**Demo mode:** invented data, no token, no network call. Used to try the app, for tests and for screenshots.

## Features

### Projects

- Types: Desktop app, Background app, Mobile app, Website, Bot, Other.
- Statuses: Planned, In progress, Testing, Production, Paused, Archived. The user chooses the status; it does not depend on health.
- Grouped list on the left, detail on the right. Above the list: clickable counters, search by name and combinable filters for status, type and server.
- Type, status and health of every project are readable in the list without clicking.
- Add from a list of the user's GitHub repositories or by hand. New repositories are announced with Add and Ignore.
- Quick idea: one line of text creates a Planned project.
- Detail with all the information and Markdown notes.
- Online version: latest GitHub release, or a manual value.

### Health

- **Direct check** for anything with a web address: while the app is open, every 60 seconds, with a button to repeat it now. 10 second timeout. Down only after 2 consecutive failures. Configurable Slow threshold.
- **Healthchecks.io** for bots without a web address: status and last signal received, with a read-only key.
- **UptimeRobot**, optional, for the 30-day history even while the app is closed, with a read-only key. Without data the history shows gaps, not a false "online".
- If the PC has no network, show "No connection" and the Unknown state, never everything in red.
- Always show when the last check happened.

### Servers and credit

- Map of the servers with the projects they host. Server health is not measured directly: if all its monitored projects are down, show "Possible server issue".
- Credit is a **calculated estimate**: the entered balance minus the renewals that happened after its date. Never save automatic deductions, otherwise two PCs would subtract twice.
- Amounts in integer cents. VAT is applied and rounded on each renewal when prices exclude it.
- Monthly renewal remembers the original day: 29 January, 28 February, 29 March. A yearly renewal does the same with 29 February. The date can be corrected by hand.
- Simulate the renewals in date order and find the first one that is not covered.
- Warning **inside the app**, at the top: amber 30 days before the first uncovered renewal, red at 14. It names the server, the date and the minimum amount to add.
- "I topped up" adds the amount to the current estimate; "Correct balance" replaces it. Both record the new date.
- Tests: several servers, same day, end of month, leap year, monthly and yearly renewals, VAT, top-up, balance already insufficient.

### App

- **Window:** always opens centred, at 52% of the width and 56% of the height of the screen's work area, never below 800×560 (minimum size). The last size is not remembered. Resizable, maximisable, full screen with F11.
- **Responsive:** adapts from 800×560 to 2560×1440, also with Windows scaling at 125% and 150%. No horizontal scrolling, no cut text.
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
- the screens were compared with `referenceUI` through screenshots at 800×560, 1000×600, 1340×810 and 2560×1440, and differences corrected
- gitleaks finds nothing
- the owner knows what works, what is missing and what to try

Push, tags and releases always need the owner's confirmation. Features outside this specification are proposed, not built.

## Where the design and this specification differ

The specification wins on behaviour, so these parts of `referenceUI` are not followed literally.

| Design | Specification |
|---|---|
| Opens at 1340×810 | 52% × 56% of the work area |
| Credit turns red within 7 days | Red within 14 days |
| "vps-beta isn't responding", server marked Down or Online | "Possible server issue"; server health is not measured |
| "Offline" when the PC has no network | "No connection" |
| "Opens in the background when you sign in" | Opens normally; closing the window quits |
| Token for the hosting provider, which supplies the servers | No such token: servers are entered by hand |
| One GitHub token | Two GitHub tokens, plus Healthchecks.io and UptimeRobot keys |
| Yearly domain among the renewals and in the monthly spend | No domains in the interface; the data only allows for a yearly frequency |
| Compact layout below 1000 px | Compact layout below 980 px, because on a 1920 px wide work area the window opens at 998 px |
| No counters or filters above the list | Counters, search and filters above the list |

## Screens missing from the design

Built with the same visual language and approved with invented data before being connected.

| Milestone | Screen |
|---|---|
| 3 | Clickable counters and filters for status, type and server |
| 3 | Edit project: every field, links, manual version, server, kind of health check |
| 3 | Notes editor with the password reminder |
| 4 | Connections: two GitHub tokens, choice of the data repository, refusal of a public one, encryption unavailable |
| 4 | Conflict: two versions side by side |
| 4 | Changes waiting to be sent, broken file, list of ignored repositories |
| 4 | First run with the right steps |
| 5 | Healthchecks.io project: last signal instead of milliseconds |
| 5 | "Check now", history with gaps, Slow threshold, Healthchecks.io and UptimeRobot keys |
| 6 | Add and edit server, renewal date correction, no servers yet |
| 6 | Credit warning at the top, VAT settings, no balance entered yet |
| 2 | Update check or download failed |
