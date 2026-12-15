# Coach web app: usability pass (decision 125)

Date: 2026-12-14. Status: draft for the user's approval.

**Superseded in part by decision 128 (2026-12-15):** the Old version, the New version switch and Colours B are removed; this look is the only one.

## Why

An external evaluator reviewed rowingpals.com/coach on 14 Dec 2026 ("Rowing Pals Coach Admin Usability Review", the
PDF in `~/Documents/rowing pals website/`). Their verdict: the coach tools follow how a club plans its week and the look
is calm and consistent, but the pages don't use a big screen, blanks and real zeros look the same, Needs you says *what*
is wrong but not *when* or *what fixes it*, coaches notify rowers without seeing who will be told, and an owner has no
view of the whole club. The user also saw, on a 2000 px window, every page squeezed to the left.

The user's words: "This website has to make sense for usability purposes. It has to be easy to use and intuitive, but it
also has to follow the design rules already set up in the app." And for the new features: "do all these but keep old
and new versions so i can compare".

**Success:** on a laptop or a big monitor a coach answers "what's happening, who's affected, what do I do next" without
hunting, every number says what it counts, and the user can flip any page between today's version and the new one to
judge it.

**Anti-goals:** a web app that looks or words things differently from the iPhone app (tokens, colours, each accent's one
job, tabular numerals, UK English, no gradients, grouped rows); new features leaking into the old version; anything that
writes to the database except through database functions.

## Already done (not part of this pass)

- **P0 deep links** (commit `c1a76b6`, live): `/coach/calendar` and every coach link now open from a bookmark, a refresh
  or a shared link (`web/_redirects`, clean `dist`).

## The user's decisions (14 Dec 2026)

1. **Wide layout: W1 with W3's "who's coming"** (canvas boards `WideFill` and `WideDay`, artifact
   `ddc38295-fee9-469f-9516-1d6fc47ed5a6`). Every page uses the window: a list, table or calendar on the left that grows,
   and the opened item in a fixed side panel on the right.
2. **Calendar opens on this week as an agenda, with a Month toggle** (the evaluator's suggestion, chosen over decision
   122 for the web only; the iPhone keeps the month).
3. **Notifications: a summary before Save/Post; switches stay on by default** (as the iPhone).
4. **All four new features:** club overview, tabs on rower pages, coach and squad filters with assigned follow-ups,
   explained predictions.
5. **Old and new side by side: a switch inside the app.** Same address, same data.

## Approaches considered for "keep old and new"

| Approach | Trade-off | |
|---|---|---|
| **A switch inside the app** | One build, one sign-in; old pages stay untouched files beside the new ones; both read the same data; `?version=` lets two tabs show one page both ways | **Chosen** |
| Two addresses (`/coach` and `/coach-next`) | Cleanest separation, but a second build, a second Supabase redirect URL, and links that differ | Not chosen |
| Canvas first, build the winner | Cheapest, but the user compares drawings, not the working app with real data | Not chosen |

## Design

Everything in sections 2 to 11 is the **new version only**; the old version stays exactly as it is today.

### 1. The version switch

- A **"New version"** switch at the foot of the side bar (`shell/SideBar.tsx`). It starts **off** (today's app) until
  the user turns it on. Remembered per browser in localStorage (a small helper like `needs/dismissals.ts`, key
  `rp.coach.version`, values `old` | `new`).
- `?version=old` or `?version=new` on any address overrides the stored choice for that tab and is kept while you move
  around in it (so two tabs compare one page). The side bar shows a small "Old" / "New" pill so you always know which
  you are looking at.
- A `VersionProvider` context beside `NeedsYouProvider`; `useVersion()` returns `"old" | "new"`.
- **Old pages are not edited.** Each page that changes gets a new component (`…PageV2.tsx` or a `v2/` folder per area);
  the route picks by version (routes are in `shell/CoachShell.tsx`). Shared services, models and rules are reused, never
  forked; where the new version needs more data, the service gains a function and the old page simply doesn't call it.
- New-only routes (`/club-overview`) and side-bar items show only in the new version.
- When the user has compared and chosen, a later task deletes the loser. Nothing is deleted in this pass.

### 2. Layout, every page

- `.coach-main` loses the 1280 px cap: content runs the full window less the side bar and a page margin. Every width
  below is a token in `coach.css` / `tokens.css`.
- Pattern **list + panel** (from W1): the left part grows; the right panel is a 440 px token; below a 1200 px window the
  panel drops under the list, below 900 px it opens over the page.
- **Forms stay readable**: editors keep the 640 px column (`--pe-max-width`), centred, with the summary panel of section
  5 beside them when the window is wide.
- **Settings-like pages (Club, Profile)** go two columns of grouped cards on wide windows, with a section index
  (section 8).
- Checked at 1024, 1280, 1440, 1920 and 2560 px wide.

### 3. Calendar

- **Opens on this week as an agenda**: seven day rows top to bottom (from the club's week start), each session on one
  line: time, kind, title, ✓N can come / ✕N can't / ?N not answered, group pills SM SW NM NW with counts, boats. Today
  marked as on the iPhone. Previous / This week / Next week buttons.
- **"Week | Month" toggle**, remembered like the version switch: W1's month, cells tall enough to list each session
  written out with its ✓N, the picked week highlighted.
- **Right panel: the picked session, who's coming** (from W3): its plan, Edit, Take the register, four group columns
  listing each rower ✓ / ✕ / ? with a COX tag and the reason if one was given, then boats with their crews. Defaults to
  the next session from now.
- The Add menu, Who's available, Attendance, Register and Share week keep their pages, with the wide layout.
- **No response deadline** exists in the data; the panel shows "?N not answered" at the top with **Remind the N** (the
  existing reminder function). A real deadline needs a migration and an iPhone change: not in this pass.

### 4. Numbers say what they count

- One formatter module `coach/shared/display.ts` (today formatters are scattered over `coach/rules/*`): counts, km,
  percentages with their parts, and a missing value with a reason: nothing recorded yet ("No sessions yet"), expected but
  missing ("Not recorded"), doesn't apply (an em dash "—", the one dash style). A real zero shows as "0".
- Every percentage shows its parts: "Attendance 82% · 9 of 11 since 1 Dec". Every total shows its period: "Erg 42.5 km
  · last 4 weeks". Charts and tables carry their unit and date range in the heading.
- Used by Rowers, Compare, Workouts, Notepad and the Notebook.

### 5. Notifications: say who before you send

- PracticeEditor, AnnouncementEditor and the series choice (edit or cancel a repeat practice, `SeriesChoice`) show a
  **summary line above Save / Post**, always visible: "Notifies 14 rowers (SM, SW) · Tue 15 Dec 06:30 · every Tuesday
  until 31 Mar (16 practices)". With the switch off: "No one is notified". Edits and cancels name how many practices
  change and how many rowers hear about it.
- The recipient count comes from the existing `audienceCount` (today shown for new practices only); announcements gain
  the same count; the series length is new (count the dates of the repeat rule) in `practiceEditorModel`.
- Defaults unchanged (on).

### 6. Needs you: when, what, and what ✓ does

- Each item gains **context**: the session or date it is about ("Tue 15 Dec 06:30 water") and how old it is ("since
  Sun"), worked out from the data the item already comes from. Items carry no date today (`kind`, `text`, `fix`, `key`,
  `name`, `group`, `facts`), so the item builders add one.
- Each item keeps its **fix** button as the main action ("Open register", "Remind 4").
- The ✓ becomes **"Hide until tomorrow"** with the tooltip "Hides this line on this browser until tomorrow; it doesn't
  fix it" (it is a local hide today and stays one). An item goes for good only when its cause is fixed.
- With section 9, items show who they are assigned to.

### 7. Rowers: table, tabs, explained predictions

- Rowers is W1's **sortable table** (name, group, side, predicted 2k, change over the period, attendance, erg km,
  answered) with the rower page in the right panel.
- **Rower page tabs: Overview · Training · Tests · Notes.** Overview: facts, attendance with its parts, flags. Training:
  volume, zones, effort, recent posts. Tests: bests, test results, entered scores. Notes: the notebook and coach notes
  for that rower. The tab is in the address (`/rowers/:id/tests`).
- **Explained predictions:** beside each predicted 2k and "improved" flag, a line such as "From 6 pieces, 1 Nov–14 Dec ·
  High confidence", read from what the Pace Engine already returns (`confidenceScore`, `confidenceFactors`, the anchor
  summary in `paceEngine/prediction.ts`); no engine change. A band of Low, Population Estimate or Insufficient Data is
  marked "rough guess". Opening it lists the pieces behind it, each linking to its
  post or test.
- Compare keeps its page and gets the same explanation on its improvement detail.

### 8. Club: sections you can jump to, owner things apart

- A section index (Details, Squads, Members and roles, Season, Tests and challenges), each a grouped card; two columns
  of cards on wide windows.
- **Owner only**, last, under its own heading in a card with a red edge: verification, hand over ownership, delete club
  (today inside `MembersSection` and `ClubDetailsSection`). Each keeps its confirm step and states the consequence in
  one line.

### 9. Coaches and squads (needs a migration)

- **Which coaches look after a squad:** Club → Squads → a squad → "Coaches" (pick from the club's coaches). New table
  `squad_coaches (squad_id, coach_id)`, written only by a new database function `set_squad_coaches(squad_id,
  coach_ids)` (owner / co-owner only), readable by club members. Today nothing links a squad to a coach.
- **Filters:** Needs you, Calendar, Rowers and the club overview get "Coach: All / Me / <name>" and "Squad: All / …" in
  the page header. "Me" shows the squads you coach.
- **Assigned follow-ups:** an owner or co-owner assigns a Needs you item to a coach ("Assign to…"). New table
  `follow_up_assignments (club_id, item_key, coach_id, assigned_by, assigned_at)`, through database functions
  `assign_follow_up` / `clear_follow_up`; `item_key` is the existing Needs you `key`. The assignee sees it at the top of
  their Needs you. It clears by hand, and stops showing once the item's cause is fixed. Coaches and managers read
  follow-ups; other members can't (squad coaches stay readable by every club member).
- **This is the first web-only data.** The iPhone doesn't show squad coaches or assignments in this pass. Migration
  `docs/migrations/2026-12-14-squad-coaches-and-follow-ups.sql`, added to `MIGRATIONS` in
  `scripts/build-production-sql.sh`; it must run on staging before the user's test.
- **Recent activity per coach** (evaluator) is not built: there is no activity log to read.

### 10. Club overview (new page `/club-overview`; owners and co-owners see the club, coaches start on "Me")

Four cards answering the evaluator's four questions, for the next 7 days and the last 7, each number opening the page
behind it:

1. **Sessions planned and crewed:** practices this week, how many have boats, empty seats.
2. **Who's coming:** answered vs not answered, by squad; Remind per squad.
3. **Records up to date:** registers taken for past practices; workouts with results from everyone who came.
4. **Who needs attention:** Needs you count by squad and by coach (assigned / unassigned); rowers with flags.

Data: the queries Calendar, Who's available, Attendance, Workouts and Needs you already make, for the whole club.

### 11. Smaller fixes from the review

- **Notepad / Notebook:** an empty session says "No scores yet for this session" with **Add scores**; "not yet" cells
  link to the rower and the missing step.
- **Workouts:** "Not yet" chips link to that rower's entry.
- **Specialist words** (rigging, boat type) get a one-line hint where they first appear, hiding after 7 days of use like
  the app's helper text (the web keeps its own count in localStorage).
- **Error and loading states:** a page that fails to load says what failed and offers Try again inside the shell, so
  the side bar stays.
- **Icons:** one stroke weight and size; every icon-only button gets an accessible name and a tooltip. (SF Symbols may
  not be used on the web, so the web keeps its own set.)

## Not in this pass

- Response deadlines (migration plus iPhone change).
- Recent activity per coach (no log exists).
- The "Powered by Netlify" badge: not the Collaboration tools setting (its heads-up display is already off); the
  builder finds the setting or plan that controls it and gives the user click-by-click steps.
- Any change to the iPhone app.

## Constraints

- Design tokens only (`tokens.css`, `coach/tokens.ts`); every numeral tabular (`.num`); UK English; no gradients; 44 px
  targets; each accent colour keeps its one job (brand `#91B8FF` interactive, rank `#EFC37C`, success `#78D7AC`, records
  `#C6ADFF`, error for destructive).
- Writes only through database functions; the two new tables have row-level security (squad coaches: club members read; follow-ups:
  coaches and managers read; owner / co-owner write through the functions).
- The old version behaves exactly as today: its tests keep passing untouched.

## Answers to the builder check (my calls, for the user to check)

1. **"Coach: Me" before any squad has coaches** shows everything, with one line: "Pick the squads you coach in Club →
   Squads". The club overview starts on "All" until the club has at least one squad with coaches.
2. **A coach** is a member with `is_coach` (as the club page already reads it). If someone stops being a coach, their
   assignments stay, marked "no longer a coach", for an owner to reassign.
3. **Needs you keys are stable** (`kind:id`, no dates or counts), so assignments don't detach. The date each kind shows:
   not answered → the next practice they haven't answered; coming less / not faster → the period it covers; not crewed /
   boat unfinished → the session's date; no erg posts → their last erg post ("never" if none).
4. **Predictions** read the engine's existing output (above).
5. **The old version stays as it looks today**, not only passing its tests: every wide-layout rule sits under a
   `.coach-v2` class on the shell, which only the new version sets.
6. **`?version=`** is read when a tab opens and kept for that tab in sessionStorage (it beats the stored choice); links
   are not rewritten. Week / Month is remembered in localStorage.
7. **Reasons** are already loaded with each answer (`attendance_responses.reason`); no data change.
8. **"Records up to date"** counts practices in the last 7 days that weren't cancelled: registers taken out of those;
   and workouts in the last 7 days with a result from everyone who checked in, out of those workouts.
9. **Who sees what** stays as today's permissions: every coach in the club reads the club's practices, answers and
   members, so the overview and the coach-by-coach counts show to all coaches; the owner-only card shows what each role
   can do today.
10. Under 900 px the side panel opens over the page with a Back button, focus moves into it, and Escape or the browser's
    back closes it. "Hide until tomorrow" uses today's dismissal store unchanged; only its label and tooltip are new.

## Left to the builder

- File names for the V2 pages and how the routes pick a version.
- Breakpoint and panel token names.
- Build order; suggested: switch → layout → Calendar → numbers → notifications → Needs you → Rowers → Club → migration
  and coaches/squads → club overview → smaller fixes.
- The checklist `docs/testing/coach-web-usability-pass.md`: the migration step first, then one section per area, each
  saying "turn New version on" and what to compare with the old one.
