# The coach web app for large screens — design

Written 13 December 2026. Status: **Part 1 approved by the user, 13 Dec (home screen V1, Add a test score kept). Part 2 approved by the user, 13 Dec.** Part 2 (each area
in detail) follows once Part 1 is agreed, area by area, as the user asked ("make a general design of everything
first then go in detail with everything"). Nothing is built.

## Why

Two coaches need it (user, 2026-12-13):

1. **A coach with an iPhone** who wants a big screen for the desk work: "planning the week and crewing boats for the
   whole squad, checking everyone's attendance and how they progress".
2. **A coach without an iPhone.** There is no Android app, so the web is "their way of managing their club". For
   them the web has to do **everything the iPhone coach version does**, not a selection.

It is also used **on a tablet such as an iPad** at the boathouse, while work is being done (taking the register,
writing scores), so every screen works by touch as well as with a mouse.

New on the web, and only on the web (user's pick, 2026-12-13): **comparisons**, charts that set rowers side by side
so a coach can decide **who goes in which boat and who to push**.

Success: a coach with no iPhone runs a squad's whole week (plan, availability, register, boats, workouts and
results) from a laptop or tablet, and any coach can see at a glance who is improving, who is coming, and where each
rower stands on the pieces.

## Goals

- The whole coach version on the web: Calendar and practices, Who's available, the register, races and events,
  Boats and crewing, Workouts and results, Rowers, the notepad, announcements, squads, Share week, and running the
  club.
- Comparisons: a squad table and charts of improvement, attendance, volume and pieces, leading straight into crewing.
- Laptop and tablet first; a phone-width browser still works (one column), but a phone coach is expected to use the
  iPhone app.
- The same database, the same database functions and the same rules as the iPhone app. Something saved on the web
  shows in the app at once and sends the same alerts (alerts are sent by the database, not by the iPhone).

## Non-goals

- Comparisons on the iPhone coach version (user, 2026-12-13: web only).
- The rower app on the web beyond what `/go` already does (no Feed, posting ergs, Rankings or PBs on the web).
  Photo reading needs Apple's Vision, which a browser doesn't have.
- App administration (decision 108's club verification for Rowing Pals admins). That stays in the iPhone app.
- Web push notifications. A coach gets alerts on the iPhone app if they have one; the web shows what's new when
  opened.
- An Android app.

## Anti-goals (a failure even if it works)

- The web and the app disagreeing: a register suggestion, an availability count or a boat drawn differently.
- A coach seeing anything on the web they couldn't see in the app (juniors' protections, decision 107; private
  posts, decision 106; rowers of other clubs).
- Crewing or the register that only works with a mouse (drag only, hover only), so it fails on an iPad.
- A rower's browser downloading the coach pages.
- A development or staging build talking to the production database.

## Approaches considered (user picked A, 2026-12-13)

- **A. One web app, two areas.** The coach pages live in the existing `web/` app at `/coach`, beside `/go`,
  sharing sign-in, the colours and type, the grouped rows and the hosting. Each area loads only its own code.
  **Picked.**
- **B. A second, separate web app.** Neither can break the other, but sign-in and the look are copied and drift.
- **C. A shared package with two thin apps.** Cleanest, most setup; pays off only with a third app.

For the home screen, five versions were drawn on the canvas **Coach web app · 5 versions**
(https://claude.ai/artifact/UPHt6zJ7EbkGJzeaXrZh33): V1 Needs you (one list of who's lacking, each with its fix),
V2 Week board (week grid by group, boats crewed in place), V3 Squad table (sortable table and compare chart), V4
Race view (each rower a boat in a lane), V5 Sunday plan (five steps to Send). **The user picked V1, 2026-12-13.**
The V1 board is the visual reference for the frame and the home screen.

For "improved": first **(a)** real test results only, which would leave most rowers blank, or **(b)** the rower's
phone saves a dated copy of its 2k prediction to a new table; the user picked (b). Research then found that the
coach's iPhone already works out every rower's prediction itself, from posts a coach may read, and that the engine
can be run for any past date. So, asked again, **the user picked rewriting the Pace Engine for the web
(2026-12-13), replacing (b)**: the same numbers as the coach's iPhone, history from day one, no new table and no
phone change.

## Part 1 — General design

### Where it lives

- **rowingpals.com/coach** on the same Netlify site as `/go` and the website. Netlify sends every `/coach/*` address
  to the app, as it does for `/go/*`.
- **Signing in** is the same as `/go` (email or username and password, Google, forgot password by code; no Sign in
  with Apple, as on `/go`). An account becomes a coach the way it does today: the club makes it one. A coach who
  signs in at `/go` gets a **Coach tools** link to `/coach`; someone who isn't a coach at `/coach` is told so and
  sent to `/go`.
- **A coach with no club yet** can create one on the web, as in the app, so a coach without an iPhone can start.
- **Which database:** the live `/coach` uses production and opens with, or after, the App Store launch, as `/go`
  does. Until then rowingpals.com is the test site on staging data (`docs/production/web-launch.md`).
- **Testing while it's built (user, 2026-12-13):** each phase goes up on rowingpals.com/coach as it's built, **with no
  link to it from `/go`** until every phase has passed; the Coach tools link on `/go` (2.1) comes last.

### The frame

- **A side bar** on the left on a laptop (icons with names), folding to icons only on a tablet held upright:
  **Needs you** (the home, with a count of what's open) · **Calendar · Boats · Workouts · Rowers · Compare**,
  then **Announcements · Notepad · Club**, and the coach's name at the foot (Profile, Settings, Sign out).

### Needs you — the home (V1, picked by the user)

What the coach sees first: **one list of what needs them, each line with its fix**, so the coach sees who's
lacking and deals with it in one place.

- **Four totals** across the top, each a filter when tapped: Answered next week (12 of 16), Attendance over 4 weeks,
  Getting faster (of rowers who post ergs), Boats to finish this weekend.
- **Filter chips** with counts: All · Not answered · Coming less · Not improving · Empty seats.
- **The list.** One line per thing: the rower (initials in their group's colour, name, group) or the boat, why it's
  here in plain words, its fix, and a ✓ to clear it. Tapping the line opens four facts (predicted 2k, improved over
  4 weeks, attendance, erg volume) and a hint (when they miss most often, how their volume compares).
  - **Hasn't said if they can come next week** → **Remind** (a WhatsApp message to them with the link to answer).
  - **Came to N% of practices in the last 4 weeks** (under 70%) → **Open rower**.
  - **No faster in 4 weeks** (predicted 2k split less than 0.3 s/500m faster) → **See pieces**.
  - **No erg posts (no iPhone)** → **Add a test score** *(an addition on the board: the coach types in a monitor
    result for that rower; needs the user's yes)*.
  - **A boat with empty seats, or a practice not crewed yet** → **Crew boat**.
- **Cleared lines** go to "Done today: N" with Undo, and come back if the reason is still true next time.
- **Next week** down the side: each day's practices with how many of the squad can come, amber under 10.
- Thresholds (70%, 0.3 s/500m, 10 rowers) are the board's; Part 2 settles them.
- **List beside detail.** Every area follows the pattern the iPhone Duo's wide layouts already use (decision 118):
  the week beside the opened practice, the boats beside the boat being crewed, the rowers beside the rower opened,
  the workouts beside the workout. On a narrow window the detail opens over the list, with Back.
- **Touch and mouse.** Every action that can be dragged can also be done by tap-then-tap (tap a seat, then a
  rower). Nothing is hover-only. Touch targets at least 44 pt, as in the app.

### Look

- The app's colours and type scale from `web/src/tokens.css`, extended for the coach pages; dark first, light
  following the system; every number in tabular figures; UK English; grouped rows (decision 99); no gradients
  (decision 100); boats drawn like the World Rowing race graphics, to scale (decisions 113–114). Not glass (Liquid
  Glass is the iPhone app's).
- Charts follow the app's accent jobs: brand blue for the rower or squad in focus, records purple for personal
  bests, rank amber for the top of a list, success green for improvement, error red only for errors.

### The areas (each gets its detailed design in Part 2)

1. **Calendar.** The month (the coach's iPhone month, decision 122) with the chosen week opened, beside the picked
   day. Add a practice (one-off or weekly, decision 73), a land workout, a weights or mixed session (decision 116),
   a water session, a race or regatta, another event. Practices show their boats inside them (decision 123).
   Cancel this one or the whole series. Term dates and Week starts on.
2. **Who's available.** This week and next by group (senior men, senior women, novice men, novice women, decision
   123), At a glance, one practice's Available by group (with side or COX); races coming up with who can race.
3. **The register.** Everyone it's for, with what they said and did and the starting mark (Present, Late, Absent,
   Excused; "Suggested" when they posted a session that day), changed with one tap each, Save register. Laid out for
   an iPad in the boathouse.
4. **Attendance.** This term, 4 weeks or custom dates, by squad and by rower, lowest first.
5. **Boats and crewing.** Sessions (today and coming up) with their boats, Not in a boat yet, Saved boats; crew a
   boat from the rowers available, with side, level and 2k prediction; seats by tap-then-tap or drag; send to the
   rowers. On a laptop the available rowers sit beside the boat, so a whole eight is crewed without scrolling.
6. **Workouts and results.** New and edit land workouts (pieces, targets, zones, reps; times typed digits-only as
   `DurationTextField` does, decisions 53, 56), who it's for, results set side by side, Share workout.
7. **The notepad.** Scores written during and after pieces on a set workout, shared by the club's coaches
   (decision 96); the notebook of past notepads.
8. **Rowers.** The roster with filters and orders (decision 62), a rower's page (tests, effort trend, volume, zone
   mix, attendance this term, posts as the coach may see them, coach's scores).
9. **Compare (web only).** Described below.
10. **Announcements.** New, edit, delete; who it's for (decision 75).
11. **Share week.** The week or one workout as the same picture the app makes (decision 110), to download or copy on
    a laptop, or share with the system's share sheet on a tablet.
12. **Club.** Members, join requests, invites and codes, roles (coach, admin, co-owner), squads, club details,
    challenges and club tests that coaches set (decision 91), and leaving or handing over the club.

### Compare (web only)

For the two decisions the user named: **who goes in which boat, and who to push.**

- **Squad table.** One row per rower: 2k (prediction, or test if newer), **Improved**, attendance, volume, and the
  latest set workout's result. Every column sorts; choose the squad and the period (this term, 4 weeks, your dates).
  Tick rowers to compare them.
- **Improved** (user, 2026-12-13: "an improvement in their erg scores no matter the distance") = the change in the
  rower's predicted 2k split over the period, in seconds per 500 m, green when faster. The prediction already learns
  from every erg post at any distance or time (decision 105), so a 5k or a 30-minute piece counts. Opening it shows
  where it came from: the rower's best at each distance or time early in the period against now.
- **Compare chart.** Any two measures against each other, one dot per rower, coloured by group (senior men / senior women / novice men / novice women): for example
  attendance across and improvement up, showing who comes and doesn't improve, or improves and doesn't come.
- **Over time.** The ticked rowers' predicted 2k across the period, one line each.
- **Pieces.** The ticked rowers on the same set workouts, piece by piece.
- **Into crewing.** With rowers ticked, **Crew a boat with these** opens crewing with them at the top of the picker.
- **Rowers without an iPhone** don't post ergs: their row shows "No erg posts", never a blank that reads as no
  improvement.

### Data and security

- **No new rules for what a coach may see.** The web reads through the same database functions and row-level
  security the app uses; anything the app can't show a coach, the web can't either.
- **Predictions are worked out in the browser** by the Pace Engine rewritten in TypeScript, from the same rows the
  coach's iPhone reads (`CoachingService.load`), and checked against `PaceEngine/golden_vectors.json`. Past
  predictions for "improved" are the engine run with an earlier date. No prediction table.
- **One new database function**, for Add a test score: a coach writes a rower's declared best (decision 117) for a
  rower in their club who has an account. Added to `MIGRATIONS` in `scripts/build-production-sql.sh`.
- **The coach's on-screen logic is rewritten for the web**: register suggestions, groups, boats inside practices,
  repeating practices, the week from Week starts on, boat drawings to scale. Each rewrite is checked against the
  same test cases as the iPhone's, so the two never disagree.
- Keys from the build-time environment files, never in code; local and staging builds use staging only.

### Phases (proposed order; the user asked for the general design first)

0. **Frame**: `/coach`, sign-in, coach check, the side bar, list-beside-detail, tokens.
1. **The week**: Needs you (with the lines the week gives: not answered, coming less), Calendar, practices, Who's
   available, register, attendance, races and events, Share week. Each later phase adds its own lines to Needs
   you (empty seats with boats, not improving with Compare).
2. **Boats and crewing**, with the Pace Engine for the web (the 2k shown when crewing).
3. **Rowers and Compare**, with Add a test score and its database function.
4. **Workouts, results and the notepad.**
5. **Announcements, squads and the club.**

Each phase ends with a checklist in `docs/testing/` and goes up on rowingpals.com/coach (staging data, not linked from `/go` until the last phase).

## Part 2 — Each area in detail

Everything below matches the iPhone coach version as it is on `main` (13 Dec 2026) unless it says **web** or
**new**. Where the app's words are quoted, the web uses the same words. Research notes per area came from the code
and `docs/design/v2-decisions.md`; file names are given so the builder can port from them.

### 2.0 Rules for every area

- **Same functions, same errors.** Every write goes through the database function the app calls (no direct table
  writes; most tables have no write policies). An error the database raises ("X is already in Y.") is shown as it
  comes, under the control that caused it.
- **Logic is ported, not re-invented.** Each Swift rule file named below gets a TypeScript twin in `web/src/coach/rules/`
  with the Swift tests' cases copied across, so both answer the same. The Pace Engine is checked against every case
  in `PaceEngine/golden_vectors.json` (66 end-to-end cases and the helper checks).
- **Time zones.** Practices, series and edits send the browser's IANA zone (`p_time_zone`) as the app does; days are the
  club's local days; weeks start on the club's Week starts on (`clubs.week_starts_on`). `web/src/rules/calendar.ts`
  already has `weekStart`, `weekRange`, `groupByLocalDay`.
- **Touch and mouse.** Tap-then-tap is the main way to do anything the app does by dragging (seats, reordering);
  dragging also works, with pointer events and a short hold on touch. Nothing is hover-only. Controls at least 44 px.
- **Unsaved changes.** Where the app asks before leaving with changes, the web asks too (in the page, and the
  browser's own warning when the tab closes). Where the app saves by itself (a water session), so does the web.
- **Loading.** Large reads are paged past Supabase's 1,000-row limit (the club's 90 days of sessions can exceed it).
  The Pace Engine runs in a Web Worker so the page never freezes while a squad's predictions are worked out.
- **Wide and narrow.** At 1,024 px and wider, list beside detail; narrower (a tablet upright), the detail opens over
  the list with Back. All widths are tokens in `web/src/tokens.css`.
- **No push on the web.** The coach sees what's new when they open the page; rowers still get their alerts, because
  the database sends them whoever saved.

### 2.1 Signing in and getting to the coach pages

- `/coach` uses the `/go` sign-in, create account, code and reset screens, and the same setup steps (username, date
  of birth, join or create a club). **Web:** Continue with Google returns to the page it started from, not always `/go`.
- **Who gets in (Claude's call after review):** an account with `profiles.is_coach`, as in the app's coach version
  (the database's coach reads all check `is_coach`). An owner or co-owner who isn't a coach sees "The coach pages are
  for your club's coaches." with **Make me a coach** (`set_club_coach` on themselves, which the database allows them).
  An admin or member sees the same words and "Ask your club's owner to make you a coach.", with a button to `/go`.
- **Someone with no club** (a new coach signing up on the web) gets through to **Join a club** or **Create a club**
  (`create_club`, the app's `ClubFormView` fields). Creating a club makes them its owner; the web then asks "Do you
  coach this club?" (Yes, ticked) and Yes calls `set_club_coach` on themselves. No migration needed.
- **Rowing and coaching:** no switch is needed on the web: `/go` is the rower's page and `/coach` the coach's. `/go`
  replaces "Coach tools are in the iPhone app for now." with a **Coach tools** link to `/coach`.
- Supabase: add `https://rowingpals.com/coach/` (and the staging and local addresses) to the Redirect URLs.

### 2.2 Needs you (home)

The V1 board. Each line has a rule, a fix and a ✓.

| Line | Shown when | Fix |
|---|---|---|
| Hasn't said if they can come next week | the rower is in the audience of at least one practice next week (`practice_audiences`) and answered none | **Remind** |
| Came to N% of practices in the last 4 weeks | under 70%, counted as the register's totals count (Present and Late attend, Excused left out), with at least 4 practices in the window | **Open rower** |
| No faster in 4 weeks (±x s/500m on predicted 2k) | the predicted 2k split today minus 4 weeks ago is above −0.3 s/500m; both predictions showable | **See pieces** (Compare, that rower ticked, Pieces open) |
| No erg posts | a rower with no erg session in 90 days and no declared best | **Add a test score** (2.17) |
| A boat with empty seats / not sent | a water session in the next 7 days with an empty seat or a boat not sent | **Crew boat** |
| Not crewed yet | a water session in the next 7 days with no boats | **Crew boat** |

- **Remind (web, Claude's call):** the app has no rower phone numbers, so Remind opens WhatsApp (`wa.me` with text, or
  the share sheet on a tablet) with the message filled in: "Hi Ben, can you say which practices you can make next
  week? rowingpals.com/go". The coach picks the chat. **Remind all** at the top of the Not answered filter does the
  same for the squad's group chat with everyone's first name in it.
- **✓ clears a line for today** on that browser (stored locally); it comes back the next day if its reason is still
  true. "Done today: N · Undo".
- **Totals:** Answered next week (N of M in an audience), Attendance · 4 weeks (the club's average), Getting faster
  (rowers at or under −0.3 s/500m, of rowers with predictions), Boats to finish (water sessions in the next 7 days
  with a line above). Tapping one sets the filter.
- **Next week** (right column): every practice next week, time, title, how many can come of its audience; amber when
  fewer than half can come.
- Thresholds are constants in one rules file so they can be changed in one place.

### 2.3 Calendar

Port of `CoachCalendarView` (decision 122) and its parts.

- **Laptop:** the month with the chosen week opened (chips: time, icon, green tick with how many said Available; races
  with how many can race; cancelled practices left out) on the left; on the right the picked day's sections as on the
  iPhone (practice cards with "N available / N can't / N no answer", Boats line, land sessions inside the practice
  (decision 123), **Take register** for today and earlier, Notepad for a land session). Under the month: Announcements,
  Challenges, "Next week's availability", "Races and events coming up". Header buttons **Share week**, **Who's
  available**.
- **Add** (on a day): Practice, Weights session, Mixed session, Land session, Water session, Race or regatta, Other
  event, each opening its editor in the right column.
- **Practice editor** (`PracticeEditorView`): What, Place, Date, Starts, Ends (2 hours after the start, decision 73),
  Every week + Until (8 weeks by default, new practices only), Squads or Whole club, Remind rowers. Series: "Save the
  change for: This practice only / This and the rest of the series". Cancel this practice / Cancel the whole series.
  Calls `create_practice` / `update_practice` / `cancel_practice`.
- **Weights and mixed** (decision 116): the plan's exercises and erg pieces, Rounds 1–20 for mixed; reorder with ↑ ↓
  buttons (and drag). Saved as the app does (`create_`/`update_practice` then `set_practice_plan`); **web:** if the
  second call fails the editor stays open with "The practice is saved but its plan isn't. Try again." and a Retry.
- **Rules to port:** `CalendarRules` (month grid, counts, defaults, terms), `RowerCalendarRules` (chips),
  `PracticeFold`, `PlanRules`.

### 2.4 Who's available

Port of `AvailabilityView` (decision 123): This week / Next week; group cards (Senior men, Senior women, Novice men,
Novice women, Not set) with ✓ ✗ – per practice and a Can come row; At a glance; the picked practice's Available by
group with side or a COX pill; **Plan boats for this session**; Races. **Web:** on a laptop every practice of the week
fits across without scrolling sideways. Rules: `AvailabilityRules.weekGroups`, `availableGroups`, `RowerGroup.of`.

### 2.5 The register

Port of `RegisterView`. One row per rower in the practice's audience: name, the line ("Said available · checked in
17:22", "Can't make it · "reason"", "No reply · posted a session today"), "Suggested" chip, the last change ("X changed
A → B at HH:MM"), and four buttons **Present · Late · Absent · Excused** with the counts above. Starting marks as the
app (`CalendarRules.startingMark`). **Save register** sends only changes (`set_attendance_marks`). **Web, for the
iPad:** two columns of rows in landscape, buttons at least 44 px, and the Save bar fixed at the foot of the screen.

### 2.6 Attendance, terms, Week starts on

- Attendance totals (`AttendanceTotalsView`): This term / 4 weeks / Custom, By squad, By rower (Lowest first). **Web:**
  side by side on a laptop.
- Term dates (`TermsEditorView`; `save_club_term`, `delete_club_term`) and Week starts on (`set_club_week_start`) live
  in **Club → Season** on the web (in the app they're in Settings and Attendance).

### 2.7 Races and events

Port of `EventEditorView` and `EventView`: Name, Place, First day, More than one day + Last day, Squads, Ask who can
race / come, Note, Delete; the page's Can race / Can't race / No answer yet lists, **Crew boats for this race**, Edit.
A coach who rows answers their own on `/go`, not here.

### 2.8 Boats and crewing

Port of the Boats tab, `WaterSessionView`, `AddBoatSheet` and `CrewBoatView`.

- **Boats:** Sessions (Today "N boats · N rowers", Upcoming, Not in a boat yet for the next session) · Saved boats
  ("Used N times", New saved boat). **Laptop:** the list on the left, the open session or boat on the right (as the
  Duo, decision 118). Delete with a red Delete button on the tile (the app's swipe), then confirm.
- **Water session:** Title, Meet at, Date, Starts, Ends, The plan; Boats with Add boat; "Send to N rowers"; Delete
  session. Saves by itself as the app does (adding a boat, sending, or leaving with a title). Starts from a practice
  (Plan boats for this session) or a race (Crew boats for this race) as the app does.
- **Crew a boat**, laid out for a big screen: the boat drawing across the top (race-graphic, to scale, the app's 34 pt
  per metre or bigger to fill the width, decisions 113–114), its seat buttons in two staggered rows under the water,
  and **the picker always open on the right**, not a sheet: "Choose for seat 2 · stroke side", rows with name, "Novice ·
  Stroke side · 2k pred. 7:01" or why they're blocked, Fits / Cox. Tap a seat, then a rower; the next empty seat is
  picked. Drag a seat onto another to swap (pointer events, hold on touch). Name, Boat type, Rigging (Custom with ⇄),
  Colour (the 13 swatches, None, **Any colour** = the browser's colour input, saved as upper-case #RRGGBB), Keep in
  Saved boats, Save boat (crewing does not save by itself), Delete boat.
- **Crew a boat with these** (from Compare): opens New boat with the ticked rowers at the top of the picker.
- Calls: `save_water_session`, `delete_water_session`, `save_session_boat`, `add_saved_boat`, `delete_session_boat`,
  `save_saved_boat`, `delete_saved_boat`, `send_water_session`.
- **Ports:** `BoatRules`, `BoatType`, `CrewRules`, the crewing view model's ordering and seat moves, and the drawing
  (`RaceBoatGeometry`, `RaceBoatParts`, `RaceBoatDrawing`, `SidewaysBoatStrip`, `BoatPalette`, `Tokens.Boat.Race`) as
  SVG. `web/src/week/waterDetail.ts` already has `seatPhrase`.

### 2.9 Workouts and results

- **Workouts:** Today, Upcoming, Past (`WorkoutRules.section`); Open notepad on today's; Notebook under Past; Delete.
- **New / edit land session** (decision 97): Pieces (+ Add piece), Title (written from the pieces unless typed), Date,
  Time, Zone (hidden on a test day), For (Whole club / Squads / Rowers, "N rowers get …"), Test day + Test, Notes for
  rowers; Set / Save. Editing doesn't alert rowers again. `create_workout`, `update_workout`, `delete_workout`.
- **Piece editor:** Distance or Time, value, Reps, Rest, Rate From–To (10–70), Split ("Auto" = each rower's own from
  the Pace Engine). **Every time is typed as `DurationTextField` does** (decisions 53, 56): digits only, the colon put
  in as you type, red when it can't be read, the old value back when you leave it (port `DurationEntry`).
- **Results:** All / Done / Not yet (Absent once the day is over); one row per rower with status, "Target x /500m · rate
  a–b" and a cell per rep against their target. **Web:** every rep in one row on a laptop. Share workout (2.14).
- Ports: `WorkoutRules`, `WorkoutService.statuses`, the auto-title from `NewWorkoutViewModel`.

### 2.10 Notepad and notebook

- **Notepad** (decision 96): Scores table, a row per rower in erg order, a column per rep; a cell from the rower's own
  post (dot), or typed (split, time or metres, rate, Sat out, Next); Add text, Add table, Notes; Summary or Every
  piece; tests with 500 m splits. Every coach in the club reads and edits it. `save_notepad`, `save_notepad_score`,
  `delete_notepad_score`.
- **Web:** typing is the way in. **Scanning the erg monitor stays in the iPhone app** (it uses Apple's on-device photo
  reading, which browsers don't have); scores a coach scans on the iPhone show on the web.
- **Notebook:** past notepads by squad, Splits / Against target, a rower's line across pages.
- Ports: `NotepadRules` (without the scanning join), `NotebookRules`.

### 2.11 Rowers

- **Roster** (decision 62): "<squad> · <order>" with the app's orders (Behind target, On target, Best to worst, Worst
  to best, Attendance, Not logged, Name); header figures; cards with week metres against target, sessions, 2k PB,
  predicted 2k ± range, attendance, flags (No recent session, Elevated effort, Likely mistagged). **Web:** a
  table-like list on a laptop, the rower's page beside it.
- **A rower's page** (read-only, decision 40): age and bodyweight only as `coach_athlete_details` returns them
  (juniors protected, decision 107), flags, this week, 8 weeks of volume, 4-week zone mix, effort, tests with W/kg,
  predicted 2k with range, this term's marks, the latest 30 posts' photos (private posts never shown, decision 106).
  **Web adds** a link to that rower in Compare.
- Reads as `CoachingService.load`: `profiles`, `daily_totals`, erg `sessions` with segments, `test_results`,
  `declared_bests`, `coach_athlete_details`, signed photo URLs. Ports: `CoachingRules`, `CoachingService.makeRower`,
  `PredictionService.history`, the Pace Engine.

### 2.12 Compare (web only)

- **Period:** 4 weeks · This term (from Club → Season) · Your dates. **Squad:** all, or one squad.
- **Squad table**, one row per rower who rows: **2k** (predicted 2k; "2k PB" when a test is newer), **Improved**
  (predicted 2k split at the end of the period minus at its start, s/500m, green at −0.3 or better, amber above),
  **Attendance** (the register's rule, in the period), **Volume** (erg metres from `daily_totals` in the period),
  **Last set workout** (that rower's average split on the latest set workout in the period, against their target).
  Every column sorts. Rows with no erg posts say "No erg posts" and offer **Add a test score**; coxes say "Cox".
- **Tick** rowers: **Crew a boat with these**, **Message them** (WhatsApp, as Remind), Clear.
- **Compare chart:** pick Across (Attendance, Volume, 2k speed) and Up (Getting faster, 2k speed, Volume); one dot per
  rower in their group's colour, ticked ones ringed and named, tap a dot to tick. With Attendance × Getting faster the
  four corners are named: "Coming and getting faster", "Getting faster, missing practice", "Coming but not getting
  faster", "Push: missing and not faster".
- **Over time:** the ticked rowers' predicted 2k, one point a week across the period (the engine run each week), one
  line each, named at the line's end (no colour-only legend).
- **Pieces:** the ticked rowers on the period's set workouts, one block per workout, their split per rep against
  target, as the results screen shows it.
- **Improved, opened:** where the change came from: each distance or time the rower rowed both early and late in the
  period, best early → best late (2k −3.0 s, 5k −1.8 s, 30′ +0.4 s).
- **Data:** the engine needs 90 days before the period's start, so the read goes back that far (paged). The coach's
  numbers leave out private posts, as on the coach's iPhone.

### 2.13 Announcements

Port of the editor (decision 75): Heading (80 characters), The details, On the Feed for (24 hours, 3 days, 1 week,
Until…), Send an alert, Post / Save, Delete ("It comes off every rower's Feed straight away."). The list shows those
on the Feed now and those that came off in the last 2 weeks. `post_announcement` (coaches), `update_announcement`,
`delete_announcement`. Port `AnnouncementRules`.

### 2.14 Share week and Share workout

The same picture as the app (decision 110; `ShareCardRules`, `ShareWeekCardView`): Which week, Who for (Whole club or
one squad), the dark card with no names, the footer "Attendance can be done at rowingpals.com/go". **Web:** drawn as SVG
and turned into a PNG in the browser; on a laptop **Download picture** and **Copy picture**, on a tablet **Share**
(the system share sheet with the picture and the link). Port `ShareCardRules`.

### 2.15 Club

What the app's Manage club, Squads and Settings → Club do, each allowed only to the roles the database allows:

- **Members:** Join requests (Accept / Decline), Invited (Withdraw, Invite again), Members; Invite a rower (search);
  Invite code (Copy, New code with "The old code will stop working."); a member's Club role, Make coach, Remove from
  club. Owner: Hand over ownership, Delete club; Leave club for others.
- **Squads:** New squad, name, members (Select all / none), Delete squad (`create_squad`, `rename_squad`,
  `delete_squad`, `set_squad_members`).
- **Club details:** name (`ClubNameRules`), description, location, focus, Who can join; verification Apply (owner).
- **Season:** term dates and Week starts on (2.6).
- **Challenges** (`save_challenge`, coaches and admins) and **Club tests** (`create_club_test`, admins and above only,
  as in the app).
- Ports: `ClubRole`, `ClubNameRules`, `ChallengeRules`.

### 2.16 Profile and settings

The coach's name and photo (Edit profile), club, Settings: helper text on/off (decision 98), Sign out, Delete account
(the `delete-account` function, as `/go`). Alerts settings stay in the iPhone app.

### 2.17 Add a test score (new)

- From a rower with no erg posts (Needs you, Compare, the rower's page): **Add a test score**: Test (2k, 5k, 6k, 30′
  and the club's tests), the time or metres typed as `DurationTextField`, Date. Saved as that rower's declared best
  (decision 117), so it goes on the test board marked ENTERED, feeds their prediction, and never counts as a PB.
- **New database function** `coach_set_declared_best(p_user, …)`: security definer, allowed only when the caller
  coaches that rower (`coaches_rower`); the rower must have an account (rowers without an iPhone have one through
  `/go`). A new `entered_by` column on `declared_bests` records the coach; the rower's Your bests shows "Entered by
  your coach" and they can delete it. Migration in `docs/migrations/`, added to `MIGRATIONS`, run on staging.
- **Claude's call after review:** the iPhone app's Your bests gains the "Entered by your coach" line (a small Swift
  change in Phase 3, with a line on that phase's phone checklist). `/go` gets no Your bests screen: a rower without an
  iPhone asks their coach, who can delete it on the web.

## Left to the builder

- Component structure, the chart library (or hand-drawn SVG), and how code is split between `/go` and `/coach`.
- Exact column widths and breakpoints, as tokens.
