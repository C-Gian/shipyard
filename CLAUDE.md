# Shipyard

Windows 10/11 desktop dashboard for personal software projects. It reads and shows; it never commits to project repositories or manages tasks. It enters a server only to read how the machine is doing.

- Progress and how to resume: `docs/PROGRESS.md`. Choices made on the owner's behalf: `docs/DECISIONS.md`.
- Behaviour: `docs/SPEC.md`. Appearance: `referenceUI/DESIGN_RULES.md` and `referenceUI/prototype.html`.
- Design wins on appearance, the spec wins on behaviour. If still unclear, ask.
- The app shows the owner's projects, not repositories. There is no Servers section: costs belong to projects, and a machine is only a view of a project.
- The design is final and deliberately flat: no shadows, glow, glass or bordered cards. The known differences are listed at the end of the spec.

## Working with the owner

- The owner is a junior developer. Explain important choices and manual steps in simple Italian.
- Milestones 2 to 7: the owner asked for autonomous work. Commits and pushes on `main`, tags and `v0.x` releases are allowed; never force, never rewrite history, never publish 1.0.0.
- Close each milestone with green checks, commit, push and green GitHub Actions, and update `docs/PROGRESS.md`.
- Do not build features outside the spec. Propose them.
- Screens missing from the design follow `DESIGN_RULES.md`; keep their screenshots, with demo data, in `docs/screenshots`.

## This repository is public

- Never put real tokens, IP addresses, usernames, server paths, balances or project names in code, tests, commits, logs, screenshots or docs. Invented data only.
- Tokens are encrypted with Electron `safeStorage` and never reach the renderer, the logs or the data repository. If encryption is unavailable, do not store them.
- Machines: the only SSH access is the reading in `src/main/machines`, with a key made by the app and limited to one script. Address, user, private key and fingerprint stay encrypted on the PC. Never use the owner's SSH keys, never connect to their machines: they run the commands.
- Never bypass gitleaks or the pre-commit hook.
- Commits use the GitHub noreply address, set for this repository only. The hook refuses any other.

## Code rules

- TypeScript strict. No `any` without a comment explaining why.
- `contextIsolation` and `sandbox` on, `nodeIntegration` off, strict CSP, minimal preload.
- Every IPC message is validated with Zod in the main process. All network calls start there.
- External links open in the browser, `http` and `https` only.
- Money is integer cents. Never persist automatic deductions.
- Data files: the other PC may run an older version. A change it could damage raises the schema version, and a migration must be repeatable and delete nothing before the new file is saved.
- No user-facing text in components: use i18next keys, English and Italian together.
- The app never imports from `referenceUI/`. Copy what is needed into the app, licence permitting.
- Demo mode makes no network calls and needs no token.
- Check the official documentation of external APIs before using them.

## Structure

| Folder | Content |
|---|---|
| `src/main` | Electron main process: window, protections, IPC, network |
| `src/preload` | The minimal bridge to the interface |
| `src/renderer` | React interface |
| `src/shared` | Types and names used by all of them |
| `tests/e2e` | Tests on the real app |
| `tests/linux` | What the key of a machine cannot do. It changes the system: only on the throwaway Ubuntu of GitHub Actions |

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Start the app in development |
| `npm run typecheck` | TypeScript |
| `npm run lint` | ESLint |
| `npm test` | Vitest |
| `npm run test:e2e` | Playwright |
| `npm run screenshots` | Pictures of the built app, in `docs/screenshots` |
| `npm run build` | Production build |
| `npm run dist` | Windows installer, in `release/` |
| `npm run secrets` | gitleaks |
| `npm run check` | All the checks above except `dist` |
