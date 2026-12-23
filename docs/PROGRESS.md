# Progress

To resume: read `CLAUDE.md`, `docs/SPEC.md`, `docs/DECISIONS.md` and this file, then continue from the first milestone that is not done.

| Milestone | State |
|---|---|
| 1. Safe base | Done |
| 2. Install and update | Done. The updates from 0.1.0 to 0.1.1 and from 0.1.1 to 0.9.0 were really tried, from the published installer |
| 3. Design, demo and projects | Done. Home is compared pixel by pixel with the prototype by the tests |
| 4. Real data | Done, tried only with a simulated GitHub: no real token was used |
| 5. Health | Done, tried with simulated services. Healthchecks.io and UptimeRobot follow their documentation: no real key was used |
| 6. Servers, credit and warnings | Done |
| 7. Finishing | Done up to 0.9.0. The owner decides on 1.0.0 |

## Notes

- Releases: raise the version in `package.json`, commit, push, wait for green checks, then push the tag `v` + version.
- Demo situations: `npm run dev -- -- --demo=down` (also `good`, `slow`, `server`, `offline`, `loading`, `empty`). `--now=2027-03-03T14:32:00` moves the clock to the day of the design.
- `npm run screenshots` makes `docs/screenshots` again after a build.

## What was really tried, and what only with invented answers

| Part | Tried |
|---|---|
| Installer, update from GitHub Releases | Really, on a Windows 10 PC |
| Encryption of the tokens | Really, with invented tokens |
| Direct checks | Really on public addresses, and with invented sites in the tests |
| Reading GitHub: repository, files, release, refused token | Really, on this public repository and without a token |
| Writing the data repository, list of repositories, conflicts | Only with a fake GitHub |
| Healthchecks.io, UptimeRobot | Really only the refusal of a wrong key. The rest with answers written from their documentation |
| Two PCs | Two copies of the data in the tests, never two PCs |
| Windows scaling at 125% and 150% | Forced in Electron on one screen: nothing is cut |
| Windows 11 | Not tried |

## Before 1.0.0

1. The owner connects the real tokens and checks that a change reaches the data repository.
2. The same on the second PC.
3. A few days of use with Healthchecks.io and UptimeRobot, if wanted.
4. Review the choices marked **Review** in `docs/DECISIONS.md`.
