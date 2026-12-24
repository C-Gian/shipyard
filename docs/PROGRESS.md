# Progress

To resume: read `CLAUDE.md`, `docs/SPEC.md`, `docs/DECISIONS.md` and this file, then continue from the first milestone that is not done.

| Milestone | State |
|---|---|
| 1. Safe base | Done |
| 2. Install and update | Done. The updates from 0.1.0 to 0.1.1 and from 0.1.1 to 0.9.0 were really tried, from the published installer |
| 3. Design, demo and projects | Done, then rebuilt with the new design |
| 4. Real data | Done, tried only with a simulated GitHub: no real token was used |
| 5. Health | Done, tried with simulated services. Healthchecks.io and UptimeRobot follow their documentation: no real key was used |
| 6. Servers, credit and warnings | Done, then replaced by the next line |
| 7. Finishing | Done up to 0.9.0. The owner decides on 1.0.0 |
| 8. New design, costs in projects, Credit | Done in 0.10.0. Every screen was compared side by side with the prototype at 1920×1080 and 2560×1440 |
| 9. Machine of a project | Done in 0.11.0, with a guide step by step in 0.11.1. Never tried on a machine of the owner |

## Notes

- Releases: raise the version in `package.json`, commit, push, wait for green checks, then push the tag `v` + version.
- Demo situations: `npm run dev -- -- --demo=down` (also `good`, `slow`, `offline`, `loading`, `empty`). `--now=2027-03-03T14:32:00` moves the clock to the day of the design.
- `npm run screenshots` makes `docs/screenshots` again after a build.

## What was really tried, and what only with invented answers

| Part | Tried |
|---|---|
| Installer, update from GitHub Releases | Really, on a Windows 10 PC |
| Encryption of the tokens | Really, with invented tokens |
| Direct checks | Really on public addresses, and with invented sites in the tests |
| Reading GitHub: repository, files, release, refused token | Really, on this public repository and without a token |
| Writing the data repository, conflicts | Only with a fake GitHub |
| Servers that become costs | Only with a fake GitHub and invented servers: in the unit tests and on the real app |
| Version 0.9.0 on the other PC | The real 0.9.0 and the new version together, on the same fake GitHub: 0.9.0 changed no new file, and when it was made to replace one the costs came back |
| Reading a machine from the app | Really over SSH, with an invented server on this PC: connecting, reading, refused key, changed key |
| Install and undo commands also pasted in a terminal, limits of the key, a key refused by `AllowUsers` | Really, on a throwaway Ubuntu 24.04 of GitHub Actions (`tests/linux`), at every push. Not on the owner's PC: it has neither Docker nor WSL |
| Healthchecks.io, UptimeRobot | Really only the refusal of a wrong key. The rest with answers written from their documentation |
| Two PCs | Two copies of the data in the tests, never two PCs |
| Windows scaling at 125% and 150% | Forced in Electron on one screen: nothing is cut |
| Windows 11 | Not tried |

## Before 1.0.0

1. The owner opens the latest version with the real data: the costs are in the right projects, and Credit has the same balance as before.
2. The second PC is updated too.
3. The owner connects a VPS from each PC, and compares the fingerprint.
4. A few days of use with Healthchecks.io and UptimeRobot, if wanted.
5. Review the choices marked **Review** in `docs/DECISIONS.md`.
