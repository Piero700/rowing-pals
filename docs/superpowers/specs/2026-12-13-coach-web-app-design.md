# The coach web app for large screens — design

Written 13 December 2026. Status: **Part 1 (general design) waiting on the user’s approval; home screen V1 picked 2026-12-13.** Part 2 (each area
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

For "improved" (user picked b, 2026-12-13): **(a)** real test results only, which would leave most rowers blank, or
**(b)** the rower's phone also saves a dated copy of its 2k prediction to the database. **Picked (b).**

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
  does; the staging copy uses staging. Each phase goes on the staging site as it is built.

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
   123), At a glance, one practice's Available (with side and COX), Can't with reasons, No answer; races coming up
   with who can race.
3. **The register.** Everyone it's for, with what they said and did and the suggested mark (Present, Present +
   Suggested, Excused, Absent), changed with one tap each, Save register. Laid out for an iPad in the boathouse.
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
- **Compare chart.** Any two measures against each other, one dot per rower, coloured by squad: for example
  attendance across and improvement up, showing who comes and doesn't improve, or improves and doesn't come.
- **Over time.** The ticked rowers' predicted 2k across the period, one line each.
- **Pieces.** The ticked rowers on the same set workouts, piece by piece.
- **Into crewing.** With rowers ticked, **Crew a boat with these** opens crewing with them at the top of the picker.
- **Rowers without an iPhone** don't post ergs: their row shows "No erg posts", never a blank that reads as no
  improvement.

### Data and security

- **No new rules for what a coach may see.** The web reads through the same database functions and row-level
  security the app uses; anything the app can't show a coach, the web can't either.
- **One new table** for Compare: dated copies of each rower's predicted 2k (the rower's phone writes one whenever its
  prediction changes; the rower and their club's coaches can read it). A small change to the iPhone app writes it.
  Added to `MIGRATIONS` in `scripts/build-production-sql.sh`.
- **The coach's on-screen logic is rewritten for the web**: register suggestions, groups, boats inside practices,
  repeating practices, the week from Week starts on, boat drawings to scale. Each rewrite is checked against the
  same test cases as the iPhone's, so the two never disagree.
- Keys from the build-time environment files, never in code; local and staging builds use staging only.

### Phases (proposed order; the user asked for the general design first)

0. **Frame**: `/coach`, sign-in, coach check, the side bar, list-beside-detail, tokens.
1. **The week**: Needs you (with the lines the week gives: not answered, coming less), Calendar, practices, Who's
   available, register, attendance, races and events, Share week. Each later phase adds its own lines to Needs
   you (empty seats with boats, not improving with Compare).
2. **Boats and crewing**, with the prediction table and the iPhone change that fills it.
3. **Rowers and Compare.**
4. **Workouts, results and the notepad.**
5. **Announcements, squads and the club.**

Each phase ends with a checklist in `docs/testing/` and goes on the staging site.

## Part 2 — Each area in detail

To be written area by area once Part 1 is approved.

## Left to the builder

- Component structure, the chart library (or hand-drawn SVG), and how code is split between `/go` and `/coach`.
- Exact column widths and breakpoints, as tokens.
