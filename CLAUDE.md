# Shipyard

Windows 10/11 desktop dashboard for personal software projects. It reads and shows; it never commits to project repositories, manages tasks or accesses servers.

- Behaviour: `docs/SPEC.md`. Appearance: `referenceUI/DESIGN_RULES.md` and `referenceUI/prototype.html`.
- Design wins on appearance, the spec wins on behaviour. If still unclear, ask.
- The design is final and deliberately flat: no shadows, glow, glass or bordered cards. The known differences are listed at the end of the spec.

## Working with the owner

- The owner is a junior developer. Explain important choices and manual steps in simple Italian.
- One milestone at a time (see the spec). At the end: run every check, say what works, what is missing and how to try it, then wait for approval.
- Ask before every push, tag or release.
- Do not build features outside the spec. Propose them.
- Screens missing from the design must be approved with invented data before they are connected to real data.

## This repository is public

- Never put real tokens, IP addresses, usernames, server paths, balances or project names in code, tests, commits, logs, screenshots or docs. Invented data only.
- Tokens are encrypted with Electron `safeStorage` and never reach the renderer, the logs or the data repository. If encryption is unavailable, do not store them.
- Never bypass gitleaks or the pre-commit hook.
- Commits use the GitHub noreply address, set for this repository only. The hook refuses any other.

## Code rules

- TypeScript strict. No `any` without a comment explaining why.
- `contextIsolation` and `sandbox` on, `nodeIntegration` off, strict CSP, minimal preload.
- Every IPC message is validated with Zod in the main process. All network calls start there.
- External links open in the browser, `http` and `https` only.
- Money is integer cents. Never persist automatic deductions.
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

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Start the app in development |
| `npm run typecheck` | TypeScript |
| `npm run lint` | ESLint |
| `npm test` | Vitest |
| `npm run test:e2e` | Playwright |
| `npm run build` | Production build |
| `npm run secrets` | gitleaks |
| `npm run check` | All the checks above |
