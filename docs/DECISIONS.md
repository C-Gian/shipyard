# Decisions

Choices made while building Shipyard without asking the owner, as they requested for milestones 2 to 7. Each one is the simplest, safest and most reversible option found. **Review** marks those worth a second look.

## Milestone 2: install and update

- **The installer is one click, for the current user only.** No administrator rights, and updates install without asking anything.
- **The release workflow repeats every check, then publishes with GitHub's automatic token.** The release becomes visible only when all files are there, so an installed app never finds half an update.
- **Shipyard looks for updates only when asked.** Nothing is downloaded or installed without a click, and a downloaded update is not installed when closing the app.
- **Unused Electron doors are closed in the installed app** (running as Node, `NODE_OPTIONS`, debugging switches, loading code from outside the package).
- **App icon: Review.** The design has none. It is a hull with the open outline and the full dot of the other icons: `build/icon.svg`.
- **Known advisories in the installer builder.** `npm audit` reports `tar` and `minimatch` inside `electron-builder`. They only handle this project's own files while building and are not in the installed app, whose dependencies have no known advisories. The suggested fix is an older version of the builder, so it was not applied.
- **Development uses its own data folder** (`Shipyard Development`), so trying things never touches the installed app.
- **"Restart to update" says that it takes about half a minute.** The design says a few seconds; the real update took about fifteen, with nothing on screen.

## Milestone 3: design, demo and projects

- **Counters and filters: Review.** The six status counters are buttons above the list; type and server are two drop-downs. In windows lower than 700 px they wait behind "Filters", otherwise the list would show only two or three projects.
- **"Check now" is the update icon beside the summary.** The words did not fit on the same line.
- **"Edit project" and "Edit server" are links in the details,** so the main buttons stay those of the design.
- **Adding a project asks only what the design asks:** name, type, status and address. Everything else is in "Edit project".
- **A project opened stays open** even if another one goes down. Shipyard opens on what is down only when it starts.
- **Deleting asks in place,** because the design forbids dialogs.
- **Links open in the browser without asking,** but only http and https addresses are accepted, twice: when saving and when opening.
- **Notes do not load images.** They would contact other sites when a project is opened.
- **Demo mode makes no network calls,** except for "Check for updates", which works only on a click.
- **One demo project is not in the design:** Beacon, a bot watched by Healthchecks.io.

## Milestone 4: real data

- **Two GitHub tokens: Review.** One can write, only to the data repository. The other only reads, for the list of repositories and their releases.
- **Each file is compared by its fingerprint.** Only a file changed in two places is a conflict; both versions are shown and nothing is overwritten.
- **The data repository is checked at every round.** If it becomes public, Shipyard stops sending and says so.
- **Changes leave after a second and a half,** and the repository is read every two minutes. GitHub projects and releases are read every fifteen.
- **Projects written before connecting** move into the first repository chosen. Changing repository later does not copy them.
- **Repositories that exist on the first connection are not news.** Only later ones are announced.
- **Removing a token keeps the copy on this PC.**
- **The tests use a fake GitHub on this PC** (`--services=`). An installed Shipyard ignores that switch.

## Milestone 5: health

- **Any answer below 400 is good;** redirects are followed. An error page or no answer within 10 seconds is a failure.
- **After one failure the state is "Unknown", after two it is "Down".**
- **When nothing answers, Shipyard also tries GitHub.** If that fails too, the problem is this PC: it says "No connection" and counts no failure.
- **History comes from Shipyard itself while it is open,** and from UptimeRobot for the rest. The percentage comes only from UptimeRobot. If some of the 30 days are missing, the words say so.
- **UptimeRobot is matched by address:** the monitor must have the same address as the project. It is read every half hour, at most one request every 7 seconds, because the free plan allows 10 a minute.
- **Healthchecks.io accepts only a read-only key: Review.** Any other key would let Shipyard see the secret address of each check, so it is shown as refused. One key covers one Healthchecks.io project.

## Milestone 6: servers, credit and warnings

- **The warning is a line under the title bar,** on every page except Credit, which says the same thing in full.
- **Renewals of today count as already paid.** A balance entered today is compared with the provider's of today.
- **A server that hosts projects cannot be deleted:** move the projects first.
- **Changing a cost or a date changes the estimate of the past too,** because nothing is saved about past renewals. The form says to compare it with the provider's balance.

## Milestone 7: finishing

- **Accessibility is checked by axe** on every page, in five situations, by the tests.
- **Trying the demo ends the first-run guide.** Afterwards the tokens are connected in Settings > Connections.
- **Seven warnings of `npm audit` stay open: Review.** They are in the program that builds the installer, not in Shipyard, and have no compatible fix yet. `npm audit --omit=dev` finds nothing.

## Version 0.10: new design, costs in projects

Older lines about servers, filters, counters, the list of repositories and the size of the window no longer apply.

- **The credit warning turns red 7 days before,** as in the new design. It was 14.
- **No filters or counters:** the new design has only the search, which also finds types, statuses and costs. The list is already grouped by status.
- **An old server waiting for a project still counts in Credit,** as "Not assigned". Otherwise the credit would look larger than it is.
- **Migrated costs are "Paid from credit",** as they were before. Those that are not have to be changed by hand.
- **Provider and panel address go into the notes** of the project, because costs do not have those fields. The whole old server also stays in the file.
- **Projects without costs keep version 1** until something in them changes, so an older Shipyard can still show them.
- **The first uncovered renewal is always shown,** even if it is far away: the last column then says how many are in between.
- **Credit looks two years ahead.** Beyond that it says that everything is covered up to the last renewal shown.
- **The middle stop of the line is "Internet".** The design put the server there. The time is one, because only one is measured.
- **"Edit project" is a button** beside the name. The repository is a small link under the costs.
- **In Italian the status is "Archiviato",** not "Archiviati": the same word is also a choice in the form.
- **The tests no longer compare pixels with the prototype:** it has other content now. They check colours, use of the space, and that nothing is cut at 13 sizes in both languages.

## Version 0.11: machine of a project

- **SSH library: `ssh2` 1.17.0,** not the 2.0.0 that came out a few days before: a new major version of something that handles keys can wait. It runs without its optional native code, which is left out of the installer. **Review.**
- **The data repository keeps only the name of the machine.** Address and user are written again on the second PC: it needs its own key anyway.
- **Project files stay at version 2.** Shipyard 0.10 does not know the new field, but keeps it when it saves a project.
- **Two names written almost the same are one machine,** for example "VPS alpha" and "vps-alpha". A machine is renamed by choosing "A new one" in its projects, and then has to be connected again.
- **How much each project uses is not read.** It would need more rights on the machine, or access to Docker, which is almost the same as root.
- **"Over 90% for 5 minutes" means every reading of those minutes.** When nobody is looking the readings are 5 minutes apart, and the machine's own counters give the average between them.
- **A warning lasts up to 11 minutes after the last good reading,** so one failed reading does not hide it.
- **After a changed key nothing is retried** until the owner asks to see the new one.
- **The user has `/bin/sh` as its shell:** the forced command needs one. The key can never reach it.
- **The proof of what the key cannot do runs on GitHub Actions,** not on the owner's PC, which has no Docker or WSL.

## Version 0.11.1: the guide

- **The credit warning at 30 and 7 days was confirmed by the owner.** It is no longer to review.
- **The interface sees address and users while a guide is open.** Before, it never did. Commands to copy cannot be shown without them; once the guide is closed they stay in the main process.
- **"Try again" is one try.** If the machine refuses again, the pause goes on. If it does not answer at all, the usual readings start again: silence is not a refusal.
- **"It doesn't match" keeps what was written,** to check the address. A key already confirmed before is never replaced.
- **A pasted result is compared on screen and thrown away.** If it does not match, "It matches" cannot be pressed.
- **After the undo command a machine can also be disconnected here only,** for a VPS that no longer exists.
- **The user for the readings must be different from the owner's own.**

## Checks

- **The secret scan skips `release/`,** like the other generated folders. It is made by `npm run dist`, is ignored by Git, and holds the libraries of other people with their authors' addresses. What is committed is still scanned, always.
