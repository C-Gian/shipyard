# Progress

To resume: read `CLAUDE.md`, `docs/SPEC.md`, `docs/DECISIONS.md` and this file, then continue from the first milestone that is not done.

| Milestone | State |
|---|---|
| 1. Safe base | Done |
| 2. Install and update | Done. The update from 0.1.0 to 0.1.1 was really tried, from the published installer |
| 3. Design, demo and projects | Done. Home is compared pixel by pixel with the prototype by the tests |
| 4. Real data | Done, tried only with a simulated GitHub: no real token was used |
| 5. Health | Done, tried with simulated services. Healthchecks.io and UptimeRobot follow their documentation: no real key was used |
| 6. Servers, credit and warnings | Done |
| 7. Finishing | In progress. Stop at 0.9.x: the owner decides on 1.0.0 |

## Notes

- Releases: raise the version in `package.json`, commit, push, wait for green checks, then push the tag `v` + version.
- Demo situations: `npm run dev -- -- --demo=down` (also `good`, `slow`, `server`, `offline`, `loading`, `empty`). `--now=2027-03-03T14:32:00` moves the clock to the day of the design.
- `npm run screenshots` makes `docs/screenshots` again after a build.
