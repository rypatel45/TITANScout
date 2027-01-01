# TITANScout

Offline-first FRC scouting app by Team 5719, the Pink Titans. Current game config: **2026 REBUILT**.

## Setup
Requires Node 22 (the version used to deploy).

```bash
node set-passwords.mjs "scout password" "lead password"   # required: nobody can sign in without it
npm install
npm run dev       # local development
npm run build     # type-check and build into dist/
npm run preview   # try the build
```

Passwords must differ and be at least 10 characters. Only their hashes are saved, in `src/config/auth.json`.

**Deploy:** commit and push to `main`. GitHub Actions publishes to GitHub Pages.
**iPhone and iPad:** in Safari, tap Share, then *Add to Home Screen*, and open the app from that icon.

## Roles
| | Scout | Lead |
|---|---|---|
| Scout matches and pits, strategy screens, own pick list | yes | yes |
| Send records, download backups, scan the event QR | yes | yes |
| Choose or share events, update online data | no | yes |
| Receive, import or restore records | no | yes |
| Master pick list | no | yes |

The password screen only deters casual visitors. With no server, it can be bypassed by someone who knows developer tools.

## Before an event (lead)
1. Sign in, then in **Settings** choose the event.
2. Open **Online data**, enter a Blue Alliance key and event code, and tap **Update**.
3. Tap **Show event QR**. Scouts sign in, tap **Scan event QR**, then switch to the event.
4. Each scout picks their name in Settings.

Run Update and share the QR again whenever the schedule changes.

## During the event
- **Match:** choose the qualification, playoff or final match, tap your robot, add the score and notes, save.
- Team and match boxes are searchable. A missing number can be typed and used.
- **Send data:** scouts open **Transfer** and show the QR codes; the lead scans them; the scout marks them as sent.
- **Rankings** are made by hand in **Pick list**. Lead can view the merged Master list.

## Data
- Everything is stored in the browser on each device. Nothing syncs automatically.
- Clearing browser data or losing a device loses records not yet sent.
- Transfer often, and download a JSON backup on the lead laptop every day.

## Online sources
- Teams, schedule and OPR: The Blue Alliance (key required, not shared by QR).
- EPA: a community-run Statbotics mirror, `api-statbotics.popcornpenguins.com/v3`. Change it in `src/online.ts`.

## Configuration (`src/config/`)
| File | Controls |
|---|---|
| `match.json`, `pit.json` | Form fields |
| `research.json` | Research screen |
| `events.json`, `scouts.json` | Built-in event and scout names |
| `teams.json`, `schedule.json`, `assignments.json` | Fallbacks when nothing is downloaded |
| `auth.json` | Password hashes (written by the script) |

A new game also needs code changes: `src/Picks.tsx` refers to some 2026 field names.

## Known limits
- In CSV exports, playoff match n is numbered 1000+n and final n is 2000+n.
- Team averages include playoff matches.
- No automated tests.
