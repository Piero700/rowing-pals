# Rowing Pals web review — brief for Claude Code (15 Dec 2026)

The PDF of the same name holds the mock-ups. Paths are relative to the repository root.
# 0. How to use this brief

- **Section A** is the vocabulary and the definitions. Apply it to every string you touch, old or new. It is a change to `docs/design/v2-decisions.md` (a new decision) and to CLAUDE.md’s vocabulary list, so write that decision first.
- **Section B** is a list of fixes that need no design decision. Each has files, the change and a check. Do them in order; most are an hour or less. They map to the user PDF’s Phase 1.
- **Section C** is the structural work (week board, session page, boats inside the outing, pad as results, Rowers absorbing Compare, /go additions). Each is written as a spec outline: proposals, data changes, pages, acceptance. Brainstorm with the user before building any of them.
- **Section D** is the test plan to run after each phase, in the house style of `docs/testing/*.md`.
- IDs `W-01…W-28` are the same as in the user’s PDF appendix. **Do not work on the “Powered by Netlify” badge (part of W-12):** removing it costs money and the user has decided to leave it for now.

**Facts about the current build you must not re-derive wrongly.** The coach app is `web/src/coach/**` with routes in `coach/shell/CoachShell.tsx:57-86`; the side bar order is `coach/shell/SideBar.tsx:6-17`; thresholds are `coach/tokens.ts:5-22` (attendanceBelow 0.7, minPractices 4, fasterBy −0.3, weeks 4, noErgDays 90, boatDays 7, amberBelow 0.5); layout breakpoints are 1024 (wide side bar, `coach/tokens.ts:2`), 1200 / 900 (ListPanel, `coach/tokens.ts:233-234`); touch sizes are `--d-hit 24px`, `--d-btn 26px` in `coach/coach-dense.css:11-17`; the rower page is `web/src/week/**` with `App.tsx` routes; /go/* is rewritten to /go/index.html by `web/_redirects`. Writes go only through the database functions the iPhone calls (decision 124).

## A. Vocabulary and definitions (write as a decision first)

### A1. Words

| Concept | Word in UI (coach) | Word in UI (rower, /go) | Code identifier (unchanged) | Replaces |
| --- | --- | --- | --- | --- |
| Any calendar item rowers answer for | session | session | practice | practice |
| Session on the water | outing | outing | practice.kind = water | Practice (Water), Water session |
| Session on the erg with pieces | erg session | erg session | coach_workouts | workout, land session |
| Session in the gym | gym session | gym session | practice.kind = weights / mixed | weights session, mixed session |
| Race or regatta | race | race | club_events.kind = race | Race or regatta |
| A rower’s own erg post | erg post | post | session (rows) | session (one of its two meanings) |
| One effort inside an erg session | piece; its repeats are reps | piece / rep | piece, reps | “piece 3” for a rep |
| Crews made public to rowers | published | — | sent_at | sent |
| Rower category | category (SM/SW/NM/NW) | — | rowerGroup | group |
| Coach-made subset | squad | squad | squads | — |
| Rowing side | stroke side / bow side / both / cox | same | side | Stroke / Bow in the roster |
| Predicted 2k change | 2k trend · 4 wks, as a signed number | — | improved | Getting faster, Not improving, No faster |
| Attendance under threshold | attendance under 70% | — | comingLess | Coming less |
| The home | This week | Your week | — | Needs you, Club overview |
| Alerts card | Needs doing | — | NeedLine | Needs you (lines) |
| Erg metres challenge / set-piece window | challenge · club test day | same | challenge, erg_event | erg event |
| Prediction source | “predicted from N erg posts” | — | paceEngine | Pace Engine, showable prediction, rough guess |
| Leaving the app | Sign out | Sign out | — | Log out |

### A2. Definitions (one each)

- **Attendance** = register marks only. Present and Late attend; Excused leaves the denominator; Absent counts against. Used everywhere the word appears. The register-plus-posted number in `coach/rules/coachingRules.ts` (`attendanceOver`) is renamed **Did the session** and shown only on the erg session’s results.
- **Answered** = gave an answer to *every* session they are invited to in the window; show “2 of 3” when partial. Window = the calendar week being looked at. Club overview’s “next 7 days” window is retired with the page.
- **Coming** = answered Available. Never label an answered count “coming”.
- **2k trend** = predicted 2k split at the end of the period minus at the start, s/500m, shown signed with one decimal. No “faster” threshold in the UI; the −0.3 constant stays only for sorting a “Needs doing” line, and that line says the number.
- **Periods**: 4 weeks = today −27 days to today, everywhere (fix the Custom default in `coach/calendar/AttendancePage.tsx`). This term = term start to today. Headings carry the period: “Attendance · 4 wks”.
- **Coach** accounts are not in the rower audience unless they also tick “I row” (new profile flag; until it exists, exclude `is_coach` from audience counts on the web).
- **Units**: `2,000 m`, `42.5 km`, `1:44.6 /500m`, `r26` in tight spaces and `rate 26` in sentences, `4 min`. One formatter in `web/src/lib/format.ts`; delete the local ones (kmText, kilometres, and the pieceTitle/autoTitle disagreement in `coach/rules/workoutRules.ts`).

## B. Fixes that need no design decision (Phase 1)

In order. Each is a small PR with its own line in the phase checklist (section D). Line numbers were checked against fbe3e8d; re-grep before editing.

| ID | Fix | Change (files, what) | Done when |
| --- | --- | --- | --- |
| W-28 | Use the app's icons on the website | The site draws its own icons, and its boat is a sailing boat: 'boats' in coach/shell/NavIcons.tsx and 'boat' in coach/calendar/CalIcons.tsx. The app has one set, generated from ICONS in docs/design/tools/rp_icons.py (decision 80); its 'boat' is a rowing shell from above with oars. Extend that script to also write web/src/icons/rpIcons.tsx from the same SVG markup, keep its Swift output unchanged, and make NavIcon and CalIcon draw from it. Never copy paths by hand. Match the app's meanings too: Boats = boat; Rowers = people; Workouts and erg sessions = stopwatch (the side bar shows a dumbbell today); weights and mixed = dumbbell; Calendar = calendar; Water session in the Add menu = boat, as in the app; water session rows in the agenda = water; race = flag; other event = calendar (the agenda shows a flag for every event today); Announcements = megaphone; Notepad = pencil; Who's available = peopleCheck; Compare = rankings. Needs you, Club overview, Club and the menu button have no direct match in the app: keep their current drawings, at the same stroke weight, and show them to the user. Check VerifiedBadge.tsx against the app's verified icon. | No sailing boat anywhere on the site; every icon the app also has is the same drawing with the same meaning, side by side with the iPhone; running the script leaves RPIcon.swift unchanged. |
| W-12b | Favicon, manifest, theme-colour, per-page titles | web/index.html and web/coach/index.html: add <link rel=icon> (marketing/website/assets/favicon.png, the app icon), <link rel=manifest> (name “Rowing Pals”, start_url /go/, display standalone, icons made from the app icon, Rowing Pals/Assets.xcassets/AppIcon.appiconset/icon-1024.png), <meta name=theme-color content=#101114>. Set document.title per route in CoachShell (“Calendar · Rowing Pals Coach”). | Lighthouse PWA installable on /go; browser history shows distinct titles. |
| W-12c | Skeleton while loading | coach/CoachGate.tsx returns an empty <main aria-busy>. Render the shell with a side bar and three grey card placeholders; same in web/src/setup/Home.tsx and WeekScreen.tsx. | A throttled load (Slow 3G) shows the skeleton within 100 ms. |
| W-04 | Rename pass (section A1) | All strings in coach/** and web/src/{week,setup,auth,account}; the share card rules coach/rules/shareCardRules.ts; the remind texts coach/needs/remind.ts; the Add menu coach/calendar/AddMenu.tsx. Server error strings are out of scope (the iPhone shares them) — note them in the decision. | grep -ri 'practice' web/src --include=*.tsx / grep -v test returns only identifiers; the copy audit’s apostrophe list is empty; no 'Log out'. |
| W-24 | Copy hygiene | Straight apostrophes at the 14 sites listed in the copy audit §2; full stops on HIDE_TIP, 'No scores yet for this session', water-session errors (coach/boats/WaterSessionPage.tsx), 'Nobody is invited…'; 'Retry' → 'Try again' (coach/calendar/PracticeEditor.tsx); 'Tap Resend code' → 'Choose Resend code' (web/src/auth/authService.ts); 'No clubs found.' only after a search (web/src/setup/JoinClubScreen.tsx). | A test in web/src that greps built strings for a straight apostrophe inside a word fails on regression. |
| W-17a | Coaches out of the audience | coach/needs/needsYouRules.ts and coach/calendar/* audience counts: exclude members with is_coach unless they are in a squad explicitly. Line text for the signed-in user says 'You haven’t said…'. | Needs you for UEA TEST shows no line about Mr. |
| W-17b | Needs you small fixes | Show 'Assign to…' and the Coach filter only when the coaching team has >1 member (coach/shared/CoachFilterBar.tsx, NeedsYouPageV2.tsx). Replace 'Hide until tomorrow' with 'Done' stored in follow_up_assignments (new columns done_at, done_by) — needs a migration; until then hide the control. | One-coach club shows neither control. |
| W-14 | Who’s available | coach/calendar/WhosAvailablePage.tsx default week = the week in the URL you came from (pass ?week=); honour CoachFilterBar; caption uses the real squad filter, not 'All squads'. | Calendar → Who’s available on 'This week' opens on this week. |
| W-19 | Share week | shareCardRules.ts footer → 'Say if you can make it at rowingpals.com/go'. coach/share/ShareWeekPage.tsx close → navigate(-1). When navigator.canShare is false, make Copy picture primary and show 'Paste it into your WhatsApp group.' Add the link as plain text under the picture in the dialog. | On Chrome macOS the dialog shows Copy picture first with the instruction. |
| W-16 | Races | coach/calendar/v2/SessionPanel.tsx event branch uses a race-specific remind text ('can you say if you can race at {name} on {day}? rowingpals.com/go'); the panel for an event renders the EventPage sections (counts, three lists, Crew boats). coach/calendar/EventEditor.tsx gets the notify summary line like PracticeEditor. | Clicking a race in the agenda shows Can race / Can’t / No answer and a Crew boats button. |
| W-15 | Register any past session | coach/calendar/v2/SessionPanel.tsx register condition → startsAt <= now (any past day). Add a Needs doing line 'register not taken' for sessions that ended >2 h ago with no marks (needsYouRules.ts new kind, fix = Take register). Club overview’s 'Registers taken' links to the first untaken register. | Tuesday’s register can be taken on Wednesday; a line appears if it isn’t. |
| W-11 | Touch targets | coach/dense-tokens.css / coach-dense.css: under @media (pointer: coarse) set --d-hit 44px, --d-btn 40px, --d-chip 36px, row 44px; register segments 44 px; keep .reg-savebar sticky. /go already does this for the phone. | On an iPad the smallest control on Register, Calendar and Crew boat measures ≥44 px in the inspector. |
| W-18 | Layout | coach.css .coach-main: margin-inline auto, or lift the 1280 cap for table pages (.rr-page, .cmp-page, .cal-page). Panels: --d-detail 288 → 440 (decision 125) where the window allows (≥1440). | At 1920 the Rowers table uses the width; no empty right third. |
| W-20 | Club first run | Attendance ‘Edit dates’ → /club#season. Add a 'Set up your club' card on the home for owners until terms, squads and week-start exist (coach/overview/useOverviewData has the reads). | A new club sees the card; it disappears when all three are set. |
| W-21 | Announcements | AnnouncementEditor: 'For' chips Whole club / squads (announcements table needs squad ids — check the iPhone’s schema before adding; if absent, schedule under C). Empty state text drops 'every rower' until /go shows them (C7). | — |
| W-23 | Focus and live regions | tokens.css: remove outline:none; one :focus-visible rule in coach-dense.css for every interactive class; aria-live=polite on 'Saved.', 'Picture copied.', register saved. | Tab through the agenda: focus is visible on every row and button. |
| W-26 | Month view | coach/calendar/MonthCard.tsx: per day show up to 3 dots (kind colour) and the ✓/✕/? counts of the first session, full titles in a tooltip; weekday headers Mon Tue … not M T W T F S S. | No truncated titles at 1024. |
| W-25 | Boats nits | CrewBoatPage: an unnamed boat is shown as 'Untitled {type}' not '2——-'; the name placeholder is visibly a placeholder. BoatsPage 'Not in a boat yet' per session, not first only. Keep the rigging hint permanently as a ⓘ. | — |
| W-10a | /go quick wins | Account as a route (/account) in web/src/App.tsx; header crumb replaced by the club name; disable Available/Can’t once startsAt ≤ now with the server’s sentence shown inline; keep a failed answer in state and retry on 'online'. | Back from Account returns to the week; airplane-mode tap sticks after reconnect. |

## C. Structural work (Phases 2–3): spec outlines to brainstorm with the user

Each outline is a proposal from the review, not a decision. Use `superpowers:brainstorming` with the user, then write the spec in `docs/superpowers/specs/` and a plan, as for decisions 124–128. The mock-ups are approximations of layout; the user decides the look.

### C1 · W-01 The week board as the home (replaces Needs you and Club overview)

*(mock-up: see the PDF)*

Needs doing · 3
●Wed 17:30 outing has **no boats** · 4 availableCrew it
●**9 rowers** haven't answered for next weekRemind 9
●Tue 17:30 erg session: **register not taken**Take register

Squad · last 4 weeks
Attendance78% · 43 of 55
Erg km612 km
2k trend (12 with data)−0.8 s/500m

123456

| Route | / → WeekBoardPage (new, coach/week/). /club-overview and the old Needs you removed; /calendar keeps the Month view and the agenda as a second tab of the same page (Week board · Agenda · Month). |
| Data | Everything already loaded by CalendarPageV2 (loadMonth / loadNextWeek, audiences, responses), plus boats per practice (practiceId link), register marks per practice (any mark → taken), and the Needs doing lines from needsYouRules (kept, re-worded, filtered to the shown week ± next week). |
| Layout | Seven columns at ≥1200; at 900–1199 a 7-row agenda (the existing WeekAgendaList); under 900 the agenda. Card = time · kind + squads · availability bar (amber <50%) · ✓ ✕ ? · readiness word. Below: Needs doing card (left, 2/3) and Squad numbers card (right, 1/3). Tokens: new Tokens.Week in coach/tokens.ts; no literal px. |
| Done state | Server-side: migration adds follow_up_done(club_id, key, done_by, done_at); a line marked done hides for every coach until its facts change (key includes the fact window). Remove coach/needs/dismissals.ts. |
| Side bar | This week · Rowers · Boats · Sessions & results · Announcements · Club · (foot) Profile. “Boats” keeps the saved-crews library and the list of outings with boats; “Sessions & results” is the old Workouts list (erg and gym sessions, past results, the notebook list). |
| Accept | From sign-in, without a click: what is on each day this week, how many can come, which outings have no boats, which registers are untaken. Share to WhatsApp from the board. The side-bar badge equals the Needs doing count under the current filter. |

### C2 · W-05 Add menu

*(mock-up: see the PDF)*
123

**Kinds:** Outing (practice kind water) · Erg session (coach_workouts) · Gym session (practice kind weights/mixed with a plan tab) · Race (club_events kind race) · Other event. Announcement, Challenge and Erg event leave the menu (`coach/calendar/AddMenu.tsx`); their pages keep their own New buttons. Add always targets the day the coach is looking at (pass the day from the board / agenda, not today).

### C3 · W-02, W-14, W-15, W-09 The session page

*(mock-up: see the PDF)*

12345

| Route | /session/:id for practices (any kind) and erg sessions; tabs /who, /boats, /register, /results (erg only), /notes. Opens as the ListPanel detail from the board at ≥1200, full page under. |
| Who’s coming | Every invited rower by category, mark ✓ ✕ ?, their note, Change (coach answers for a rower through the same answer function with a coach flag — check the iPhone’s RPC; if it rejects coach writes, this is a server change), reminded at (new table reminders(practice_id, user_id, by, at) written when Remind is used). At a glance: available · can’t · no answer · coxes available. |
| Boats | The water session becomes the outing’s boats. Data: every water_sessions row gets a practice_id (migration: create a practice for each free-standing one, kind water, same times); the UI never creates a water session without a practice. boats/WaterSessionPage.tsx folds into the tab; “Give the session a title first” goes (the outing has a title). |
| Register | RegisterPage as a tab; any past session; 44-px segments on touch; Save sticky. |
| Notes | Session notes (existing notepad notes field for erg sessions; new session_notes for practices) plus per-rower notes (new rower_notes(rower_id, author, session_id nullable, text, at)) shown on the rower’s Notes tab. @mention in a session note files a copy against the rower. |
| Accept | Wednesday’s outing: who’s coming, crew it, take its register and write a note without leaving its page. Boats made from the Boats side-bar item always belong to an outing. The agenda never shows an outing twice. |

### C4 · W-06 Crewing

*(mock-up: see the PDF)*

12345

- The mock-up’s hull is only a placeholder. Use the existing realistic race-graphic boat on blue water (decision 113).
- Seats are drop targets on the hull (`boats/drawing/RaceBoat.tsx` seat buttons move onto the drawing; the staggered rows under the water go). Keep `useSeatDrag` semantics (hold 250 ms, 8 px scroll threshold).
- Picker (`coach/rules/crewPicker.ts`): offer everyone invited; sections Available (sorted by fit, then 2k), No answer (grey), Can’t (folded with reason). Controls: Hide can’t · Sort by 2k / name / side.
- Default boat type from the number available in the picked squad (≥9 with a cox → 8+, 5 → 4+, 4 → 4x/4−, else 2x/1x); `crewPicker.newCrewDraft` currently 4−.
- “Send” → “Publish N crews to M rowers”; tile state Published / Changed since publish / Not published; the week card shows “boats sent” only when every boat is published.
- Saved boats stay as “Save as crew” on the boat and a “Use” list beside the picker.
- Accept: a fresh eight with a cox from the outing page in ≤ 14 clicks (type, 9 seats, publish); an unanswered rower can be seated and shows ? on the tile.

### C5 · W-03, W-09, W-22 The pad as the Results tab

*(mock-up: see the PDF)*
12345

- `coach/notepad/NotepadPage` and `workouts/ResultsPage` merge into the erg session’s Results tab: one grid (rowers × reps), Splits / vs target toggle, the entry bar fixed under the grid, erg order, Share results. Keep `useNotepad`’s entry model and limits.
- **Counts-as-test**: on a test-day session each typed time has a per-rower switch (default on) that writes a declared best through the existing coach-entered-bests function (migration 2026-12-14-coach-entered-bests.sql), marked Entered; the rower’s later verified post replaces it. The legend “None of it counts…” goes.
- Per-rower note (✎) → `rower_notes` (C3). The rower’s Notes tab lists notes and score lines together, newest first.
- Notebook: a list (session · date · squad avg · vs target · who noted) with a rower filter replaces the page-turner (`coach/notepad/NotebookPage.tsx`). The Notepad side-bar item goes; the list is under Sessions & results › Past.
- Accept: twelve 2k times typed on the pad appear on the 2k board as Entered and in each rower’s PB history; a note typed for Jack during a session shows on Jack’s page.

### C6 · W-07, W-08 Rowers absorbs Compare

*(mock-up: see the PDF)*
12345

- `/compare` redirects to `/rowers`. Period control (4 weeks · This term · Your dates) and Columns picker move to the Rowers header; every column heading carries the period.
- Columns: Rower · Side · 2k now (±) · 2k · 8 wks sparkline · 2k trend · period (signed s/500m) · Attended (n of m · %) · Erg km · Answered (n of m this week). Attendance per A2. Sticky header, horizontal scroll, Export CSV (client-side).
- Chart: one SVG line chart (`compare/OverTimeChart.tsx` reworked): y = predicted 2k as m:ss with gridlines at round values, faster up and labelled; x = dates with ≥4 ticks; one point per week; the last value labelled; verified tests as diamonds; ticked rowers add lines named at the end (≤ 6, then a legend). Delete CompareChart (scatter) and the quadrant names in `compare/compareRules.ts`. Volume bars get y ticks (km).
- Keep: Crew a boat with ticked rowers; Pieces view moves to the erg session’s Results tab.
- Accept: no axis without numeric ticks anywhere in coach/**; the word “speed” absent; one attendance number per rower across Rowers, the rower page and Needs doing.

### C7 · W-10, W-21 /go additions

*(mock-up: see the PDF)*
Sun 27 Dec
10:00**Norwich Head** · River WensumCan you race?YesNo
Coming up
24 Jan**BUCS Head** · Boston Can you race? YesNo

Kept from todayOne column, big buttons, Available / Can't inline, reason only on Can't, check in 30 min before.
On Android it should installA web-app manifest and icon so “Add to Home screen” gives a Rowing Pals icon, full screen and the right theme colour. Today /go has no manifest, no icon link and no theme-color.

12345

- Announcements: load live announcements (same read the Calendar’s BelowMonth uses) and show the newest at the top of the week; a “More” sheet lists the rest.
- “Coming up”: events with asksAvailability beyond next week (new read in `week/weekService.ts`; today limited to the two loaded weeks).
- Note on Available: ReasonSheet opens for Available too, optional, same column. Server already stores reason per response.
- Counts under the row: “11 coming · 2 can’t” from the practice counts the coach already gets (needs an RPC rowers may call: check RLS on practice_responses; if rowers cannot read others’ answers, add a counts function).
- Manifest + icons (B/W-12b), retry on reconnect, Account route (B/W-10a).
- Accept: an Android rower installs /go, sees today’s announcement, answers a race six weeks ahead, and leaves “can only do the first hour” on Available.

### C8 · W-13 Calendar editing

- Copy last week (server function that clones practices and erg sessions one week forward, no answers); drag a card to another day on the board (one call to update_practice with the new day; a series asks “this one only / rest of series”); “Every week” allowed on edit (creates the series from this instance forward).
- Accept: next week set up from last week in two clicks plus edits.

## D. Test plan per phase (house style)

Write these as `docs/testing/web-review-phase-1.md` etc., with the usual “What you need”, minutes table and tick boxes. The lines below are the content.

### Phase 1 (section B)

- Side bar, Add menu and Calendar: every icon matches the iPhone app’s, and the boat is the rowing shell with oars, not a sailing boat.
- /go on Android: Add to Home screen gives the Rowing Pals icon and opens full screen; the tab bar colour is the app’s ground.
- Slow 3G: the skeleton shows at once on /coach/ and /go/.
- Read the side bar, the Add menu, the Calendar agenda and a session panel: no “practice”, “workout”, “land session”, “Getting faster”, “Coming less”, “Log out”. Every apostrophe curly; every error sentence ends with a full stop.
- Needs you (interim) shows no line about you, the coach; a one-coach club shows no Assign to… and no Coach filter.
- Calendar on This week → Who’s available opens on This week with the same squad filter.
- Share week on a laptop: Copy picture is the first button and says to paste it into WhatsApp; the link is plain text; Close returns to the page you came from.
- A race in the agenda shows Can race / Can’t / No answer and Crew boats; Remind for a race names the race.
- Tuesday’s register can be taken on Wednesday; an untaken register appears as a line.
- iPad: Register segments, agenda rows and crewing seats all ≥44 px; the register’s Save stays on screen while scrolling.
- Tab through the agenda and a form: focus visible everywhere; VoiceOver announces “Saved.”
- Month view at 1024: no truncated titles; Mon…Sun headers.

### Phase 2 (C1–C6)

Write per spec; the acceptance lines above are the headings.

### Phase 3 (C7–C8)

The Android week: a rower with no iPhone answers, notes, installs, and a race six weeks out; the coach copies a week and drags a session.

### Numbers check (every phase)

- Pick one rower. Count their Present/Late/Absent/Excused marks in the last 4 weeks by hand. The Rowers table, the rower page and Needs doing all show the same n of m and %.
- Pick a week. Count answers by hand per session. The board card, the session page and the share picture agree.

### Research base used for conventions

Spond (attending / declined / not responded, no Maybe, remind non-responders, admin registers attendance), Heja (going / not going / unanswered, notes), TeamSnap (lock availability as attendance), Pitchero (Prompt these players; Not published / Published to players), Row HQ (outing, crew, seat, saved crews, publish the week’s outings), CrewLAB (practice, lineups, take attendance), Concept2 Logbook (verified vs entered), TrainingPeaks (one athlete per chart, squad as a table of deltas), NN/g data tables and complex-application design.
