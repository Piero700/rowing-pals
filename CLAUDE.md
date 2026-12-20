# Rowing Pals

An iOS social app for rowers. Users post a training session as two simultaneous photos
(rear camera on the erg monitor, front camera on themselves), an on-device algorithm reads
the numbers off the monitor photo, and those numbers feed the feed, the profile and the
leaderboards.

**Erg only.** The app logs indoor erg sessions read from the monitor photo — nothing else. On-water
logging was removed (decision 54, 2026-10-14) and is not to be built unless the user asks for it
again (it may return later if rowers ask for it). Older docs that mention water sessions, an
erg/water split or a Water leaderboard filter are superseded.

## How to work on this project — read first

- **Build exactly what the user asks for, in full.** No reduced scope, no "simpler version",
  no stubbed parts presented as done, no silently skipped requirements, no substituting your
  own idea for theirs. If something in a request is genuinely impossible or conflicts with
  another rule, say precisely what and why *before* building, propose the closest full
  alternative, and let the user decide. Never quietly compromise.
- **The user's latest instruction overrides anything written in this file or in `docs/`.**
  That includes the design. If they ask for a change to the look, layout, colours or a
  feature, do it, then update the relevant doc so the files match the app again.
- Ask before building anything the user has not asked for.
- **Usability first (user, 2026-12-18).** The app has to make sense. The UI and UX matter as much as
  any feature, in the app and on the websites, and every detail, however small, matters. A screen or
  page isn't finished until a rower or coach could use it without help: the next step is obvious, the
  state is clear (which day, who is notified, saved or not), cancelling and undoing are easy, and the
  words are the vocabulary below. Run `/rp-ux-review` after any change to a screen or page, before
  calling it done, and fix the small findings too.
- **Show, don't describe.** For an open question about the look, draw two or three drafts on one sheet
  first; the user decides by seeing them.
- **Never bring back a look the user rejected.** They are listed in `docs/design/rejected-looks.md`;
  check new work against it, and add to it whenever the user turns something down.
- **Point out additions.** Anything built beyond the design or brief is listed in the report and the
  test checklist so the user knows to check it.
- **When the user has to do something themselves:** numbered, click-by-click steps; SQL with their
  real ids already filled in (ask for a screenshot of the ids first). Ask important questions with
  the question card, not at the end of a long message.

## Read these first

- `docs/design/v4/` — **the latest canvas (2026-10-05)**: the app as built plus the Coaching
  section and updated Rankings/Settings screens (decisions 34–38). Where a screen is in v4, v4
  wins over v3. Build order in `docs/design/coaching-build-plan.md`.
- `docs/design/rowing-pals-v3-spec.md` + `docs/design/v3/` — **the current design (v3,
  2026-09-25), the visual source of truth for look, sizing and layout.** Exact per-screen
  values are in `docs/design/v3/RP Screen.dc.html`. **Read the relevant section before
  building any UI.**
- `docs/design/v2-decisions.md` — product decisions; they win over any prototype.
- `docs/design/rowing-pals-redesign-handoff-v2.md` — v2 spec, still the reference for
  features and behaviour v3 doesn't redraw.
- `docs/design-brief.md` — older screen-by-screen brief. Where it disagrees with the v2
  handoff, the handoff wins.
- `docs/build-plan.md` — sequencing, environments, App Store requirements.

## Stack

- SwiftUI, targeting current iOS (Liquid Glass design system)
- Supabase — Postgres, Auth, Storage, Realtime
- Vision framework for on-device OCR (no cloud OCR, no per-image cost)
- No third-party UI libraries. If a component seems to need one, ask first.
- Web page for rowers without an iPhone (decision 110): React, Vite, TypeScript in `web/`, built to static files for rowingpals.com/go, and the coach web app (decision 124) for rowingpals.com/coach.

## Hard rules — never do these

- **Never hand-edit** `Rowing Pals.xcodeproj/project.pbxproj`. Source files go in the
  synchronised folder and Xcode picks them up. If a file isn't being compiled, say so
  rather than editing project structure.
- **Never hardcode** a Supabase URL, anon key, or any secret. They come from the
  `.xcconfig` for the active build configuration, surfaced via Info.plist.
- **Never commit** an `.xcconfig` containing real keys. They are gitignored.
- **Never point a Debug build at the production Supabase project.**
- **Never hardcode a colour, font size or spacing value in a view.** Every visual value
  comes from a token in `DesignSystem/`, so a redesign is a change in one place.
- **Never use proportional figures** for any number the user reads. Every numeral in this
  app sits in a column with other numerals at some point.
- **Never force-unwrap** outside of tests.

## Design system

The design is **current, not permanent**. Since decision 42 the type scale and spacing follow
the v4 canvas (Apple's iOS sizes, 8-point grid); the palette below is unchanged. The values below describe the v2 design
(captured 2026-09-17, full spec in `docs/design/rowing-pals-redesign-handoff-v2.md`). When
the user changes the design, update `DesignSystem/` and the docs; do not treat this section
as a reason to refuse.

Structure that should survive any redesign:

- All colours, radii, spacing and type styles are named tokens in `DesignSystem/`. Views use
  tokens only. Each accent colour has one job; a colour outside its job is a bug.
- Dark mode is the primary design. Light mode must work but is secondary.
- Typography: SF Pro. **All numerals use `.monospacedDigit()`.**
- **Every screen swipes back from the left edge** (decision 61). Push new screens through the
  navigation stack (an `AppRoute` in `RouteHost`) or present full-screen areas through `RouteHost`,
  and the swipe comes for free (`App/SwipeBackNavigation.swift`, `edgeSwipeToDismiss()`); never
  turn it off.
- **Grouped rows (decisions 97, 99), app-wide:** one card per group with 12 pt corners and a hairline edge, 44 pt
  rows with the label left and the value right, Save top right, destructive actions as red rows, and an action at the
  foot of a card as a thin `CardLinkRow`. Build new forms and lists from `DesignSystem/GroupedForm.swift` and
  `Tokens.Grouped`, not label-above-box fields or a card per row.
- **The Feed page's corners (decision 101)** are rounder than the rest of the app: use `Tokens.Feed` there and nowhere else.
- **No gradients (decision 100):** solid colours only, for fills, buttons, cards and fades. The one exception, kept by the
  user, is the glass rim in `GlassSurface`.
- **Helper text is marked, not hard-coded (decision 98):** explanatory notes and hints use `.guidance()` (or
  `GuidedText` for an empty state's hint) from `DesignSystem/Guidance.swift`, so they hide after 7 days of use or
  when turned off in Settings. Never mark errors, empty-state facts or anything needed to use a screen.
- **Pull to refresh is `.pullToRefresh { }`** (`DesignSystem/PullToRefresh.swift`), never `.refreshable`: iOS can cancel a refresh
  part-way, and the screen then showed that as an error.
- **Every workout time is typed with `DurationTextField`** (decisions 53, 56): digits only, the colon
  put in as you type.
- **Wide windows (decision 118, iPhone Duo):** at 700 pt or more (`Tokens.Wide.breakpoint`) **and** with the Duo's
  right-hand strip (the rail's, below) the window is wide; an ordinary iPhone on its side stays the phone. Read
  `\.layoutWidth` (`LayoutWidth`, measured from the window by the shell; never `UIScreen`, idiom, orientation or size
  class). A wide screen is its own small `…WideView` beside the phone view, sharing its view model, so the folded layout
  never changes. It is the phone's content side by side and bigger, nothing added (the user's 2026-12-12 revision).
  Lists with a detail use `AdaptiveSplit` (`App/`); forms use `.readableColumn()` (capped at `Tokens.Wide.formMaxWidth`).
  Every wide width, gap and column count is a token in `Tokens.Wide`. Keep selections and drafts in state both layouts
  share, so they survive folding. **Tab rail:** when the window has a right-hand safe-area strip at least
  `Tokens.Wide.railMinStrip` wide (the Duo open or folded, 84 pt), the tab bar stands upright in it
  (`FloatingTabRail`). Read `\.tabBarPlacement` (`TabBarPlacement`, `.rail` or `.bottom`, measured from the strip, never
  from `LayoutWidth` or the device). A screen's bottom margin is `tabBarPlacement.scrollBottom`, never
  `Tokens.Spacing.tabScrollBottom` directly. A horizontally scrolling row that must not run under the rail gets
  `.sidewaysRowClip()` (`SidewaysRowClip`).

**Liquid Glass is a permanent requirement**, whatever else changes. Glass surfaces carry a
darkened outer edge and a specular top rim — a flat translucent rectangle is not glass.
The tab bar floats detached from the screen edge, shrinks on scroll down and expands on
scroll up. Content scrolls under it. Respect Increase Contrast / Reduce Transparency with
a more opaque fallback.

Current v2 palette (dark / light):

| Token | Dark | Light | Job |
|---|---|---|---|
| `Accent.brand` | `#91B8FF` | `#214FA3` | Interactive elements, active tab, links, the Log button (solid), Settings switches |
| `Accent.records` | `#C6ADFF` | `#67409B` | Personal bests, avatars, the rank-hero card |
| `Accent.rank` | `#EFC37C` | `#84500B` | The #1 leaderboard row and rank-movement indicators |
| `Accent.success` | `#78D7AC` | `#176A4A` | Success confirmation; the Review screen's "Include on leaderboards" switch |
| `Accent.verified` | `#91B8FF` | `#214FA3` | The verified-club tag beside a club's name (decision 98); brand blue's value, its own role |
| `System.error` | `#FF766F` | `#C93C36` | Error/destructive text and controls |
| `Ink.primary` / `.secondary` / `.faint` | `#F7F8FC` / `#BBC0CE` / `#A3ABBA` | `#111723` / `#3E4C61` / `#4E5C70` | Text levels |
| `Base` | `#101114` | `#EDF0F5` | Screen/card ground |
| `Surface.card` / `.raised` / `.line` | `#1B1C21` / `#292C34` / `#464A56` | `#FFFFFF` / `#DCE2EC` / `#949EAE` | Card levels and borders |

## Domain vocabulary — use these exact words in code and UI

Naming drift across sessions is expensive. These are the terms:

- **split** — pace per 500 metres, stored as `split_ms: Int`. Never "pace".
- **rate** — strokes per minute. Never "cadence", never "spm" in identifiers.
- **piece** — one continuous effort.
- **segment** — one monitor photo inside a session, labelled warmup / main / cooldown / extra.
- **session** — one training outing. Has one or more segments.
- **erg** — the machine. Never "rowing machine" in code.
- **novice / senior** — experience level in UK university rowing, not age. A novice is in
  their first season.
- **On the web (decision 129)**: a session rowers answer for is a **session**, on the water an **outing**, on the erg an
  **erg session**, in the gym a **gym session**; crews are **published**. Never "practice", "workout" or "land session" in
  web copy (code names stay). **Answered** = every session asked about that week; **attendance** = register marks only.
- **UI copy uses UK English**: metres, not meters. Code identifiers stay `distance_m`.
  Session and post distances always show in metres; only leaderboard totals have a
  metres/km toggle (display only — storage stays whole metres).

## Architecture

```
Rowing Pals/
  App/                  entry point, root navigation
  DesignSystem/         tokens, glass modifiers, shared components
  Features/
    Feed/               views + @Observable view models
    Capture/
    Leaderboards/
    Profile/
    Onboarding/
  Core/
    Models/             Codable structs mirroring database tables
    Services/           SupabaseClient, OCRService, StorageService
    Extensions/
```

Rules: `Features/` may import `Core/` and `DesignSystem/`. `Core/` imports neither.
No feature imports another feature.

## Swift conventions

- `async/await` throughout. No completion handlers.
- `@Observable`, not `ObservableObject`.
- All durations stored as milliseconds (`Int`). Format only at the view layer.
- All distances stored as whole metres (`Int`).
- Dates for streaks and charts use the **user's local calendar day**, never UTC.
- One type per file, named after the type.

## Verification — do this, don't skip it

After any change:

1. Build for the simulator and report the actual result.
2. For a UI change, run it, take a screenshot, and compare against the prototype or the
   relevant section of the v2 handoff. Say what differs (`/rp-verify` does this for the iPhone).
3. For any change a person sees, in the app or on the web, run `/rp-ux-review`: walk the screen as
   a rower or coach would, check it makes sense, and fix the small details too.
4. Never report a task complete on the basis that the code looks right.

## Current focus

**Tested by the user, 2026-12-15: everything looks good.** The user has finished testing everything built so far, the app and
the web pages (`/coach`, `/go`), so no checklist is waiting on them. Any older note below that says one is open is history.

**On `main` (2026-12-20): club management on the web** (decision 137): the club's money, races, safety, boats and committee, on
`/coach` and `/go` (the iPhone in the next app update). Nobody pays through the app; it records who has paid. Coach app: **Payments**
(`coach/payments/`, `/payments`, admins only, under Club), **Races** (`coach/races/`, `/races` and `/races/:id` with Who can race · Boats ·
Entries · Travel; `/calendar/event/:id` redirects there), Safety (`coach/safety/`: Rowers columns, a rower's Safety tab, the water flag in
This week's header, launch driver and incidents on a session, Club › Safety), **Boats › Fleet** (`coach/fleet/`), and Club's Committee,
Documents and New joiners. Needs doing gains the club's jobs (`needs/clubNeeds.ts`, read by `needs/clubNeedsService.ts`). /go
(`web/src/go/`): To do, a fee's page and kit order, a race's Getting there, My safety details, Report damage, Your club. Medical notes are
written only by the rower and read only by coaches and the safety officer, never in a list or CSV. Migration
`docs/migrations/2026-12-20-club-management.sql` (in `MIGRATIONS`): **run on production and staging (2026-12-20)**, live on rowingpals.com;
`send-push` deployed to both. Never add a second foreign key between two tables a page embeds (PGRST201 broke sign-in on 2026-12-20):
name the link in the select instead. **Delete fee** (`2026-12-20-delete-fee.sql`, in `MIGRATIONS`): not yet run on staging or production. Spec `docs/superpowers/specs/2026-12-20-club-management-design.md`, drafts `docs/design/club-management-drafts/drafts.html`,
checklist `docs/testing/club-management.md`. Earlier:

**On `main` (2026-12-16): adding and editing beside the week, in the coach web app** (decision 136). `CalendarLayout` (`shell/CoachShell.tsx`) keeps one
`WeekPage` mounted; every Calendar form opens in its right-hand panel with `FormHead` / `FormFoot` (`calendar/v2/FormPanel.tsx`) and tells the week
its day through `useFormDraft` (the dashed card). Clicking a week in the Month opens it there. `calendar/TakeOff.tsx` is the one Cancel session / Delete button. No
migration. Checklist `docs/testing/coach-session-panel.md`. Earlier:

**On `main` (2026-12-15): the main website refresh** (decision 134): real boats, corrected
copy, a coach site section, Sign in / Create account, and the `/coaches/` sign-up page. How it is made: `marketing/README.md`.

**On `main` (2026-12-15): the web review, Phase 3** (decision 133): rowers on /go, and planning a week
quicker. Spec `docs/superpowers/specs/2026-12-15-web-review-phase-3-design.md`. `docs/migrations/2026-12-15-web-phase-3.sql` was
run on staging by the user (2026-12-15; in `MIGRATIONS`); where it hasn't run the new parts stay hidden. /go (`web/src/week/`): announcements, Coming up, who is coming, notes with
Available (the iPhone too). Coach app (`web/src/coach/calendar/plan/`): Copy last week, dragging a session to another day or Move to…, Every
week on a session already made. A new day clears a session's answers (trigger `practice_day_changed`). Checklist
`docs/testing/web-review-phase-3.md`. Earlier:

**On `main` (2026-12-15): the web review, Phase 2, one page per session** (decision 130), all seven parts; spec
`docs/superpowers/specs/2026-12-15-web-review-phase-2-design.md`. **Part 1, the database, and decision 131** (silent new
sessions, a weekly "which sessions can you make" alert, **Ask for a crew**, a cox's **Boats this week**) are on `main` and set up
on staging (both `docs/migrations/2026-12-15-*.sql` run, `send-push` deployed). **Part 2, This week, is on `main`:** `/` is the
week as seven day columns (a day list under 1200 px) with Month as a tab, **Needs doing** (grouped, ✓ and Undo for every coach,
Assign to…) and the squad's last four weeks under it; the side bar is This week · Rowers · Boats · Sessions & results ·
Announcements · Club. Club overview and the separate Calendar page are gone (old addresses redirect); Attendance
opens from Rowers. The page is `calendar/v2/WeekPage.tsx`; its lines are
`needs/needsDoing.ts`. No migration. **Part 3, the Add menu, is on `main`:** Session (Outing, Erg session, Gym session) and Event
(Race, Other event). An outing is `PracticeEditor` with `?kind=outing`, saved by `save_outing`; for the rest of a series
`saveOutingSeries` writes only the words that changed, so each week keeps its own plan; an erg session has **Ask rowers if they can come** (`save_erg_session`). No
migration. **Part 4, the session page, is on `main`:** `/session/:practiceId` (`session/SessionPage.tsx`) with Who's coming, Boats,
Register, Results and Notes as `?tab=`; `/session/erg/:workoutId` for an erg session that doesn't ask. The register, boats and results
pages are these tabs, old addresses redirect, and a race has its boats on its own page. An erg session's note is its notepad's Notes; any other's is
`session_notes`. Typing @ copies a paragraph to that rower's notes (`session/mentions.ts`). No migration. **Part 5, Crewing, is on `main`:** seats are buttons
on the hull and names are tags; the list has everyone invited (Available, No answer, Can't, Already in a boat); a boat opens in its outing or race
(`?outing=&boat=`, `CrewBoatPage` with `inside`; never mounted together with `WaterSessionPage`, as only one leave guard works); Save as crew and Use;
Not published / Published / Changed since published from `session_boats.last_sent_at` (`docs/migrations/2026-12-15-boat-changed.sql`, run
on staging). **Part 6, Results, is on `main`:** the Results tab (`workouts/ResultsTab.tsx`) is the old
results page and the Notepad as one table (`ResultsTable.tsx` on `notepad/useNotepad.ts`; a post wins over a typed score) with the typing bar under it;
on a standard test day typed times become test times only by **Save test times** (`useTestTimes.ts`, `testTimes.ts`, `record_test_times`), which lists who
changes first; `/workouts` is Sessions & results (`sessionList.ts`, `useSessionList.ts`: erg and gym sessions, squad and rower filters); PB history and a
rower's tests include entered times (`rowers/enteredTests.ts`). The Notepad and Notebook pages are gone (old addresses redirect). No migration.
**Part 7, Rowers and squad announcements, is on `main`:** Compare is gone (old addresses redirect) and `/rowers` is one table (`rowers/v2/RowersPageV2.tsx`,
rows and CSV from `rosterTable.ts`) with a period, Category, Columns and Export CSV, and the predicted 2k chart under it (`compare/OverTimeChart.tsx`, a line per
ticked rower); attendance has one function behind it, so a rower's page shows the table's figure. A rower's **Notes** tab (`RowerNotes.tsx`) has coaches' notes
(`rower_notes`, never shown to the rower or put in the CSV) and typed scores; an announcement is for the whole club or chosen squads. No migration. **Netlify credits:**
each live web update costs 15 of 1,000 a month and the user wants them spared, so push `web/` changes to `main` once per finished batch.
Checklist `docs/testing/web-review-phase-2.md`. Database tests: `docs/migrations/tests/`. Earlier:

**On `main` (2026-12-15): the web review, Phase 1** (decision 129), for the coach web app and `/go`: the app's icons, one set
of words, coaches out of the counts, registers to take, race answers, 44 px touch sizes, one focus ring, offline answers.
No migration and no iPhone change. Checklist `docs/testing/web-review-phase-1.md`. Earlier:

**On `main` (2026-12-15): one version of each web page, in the cool greys** (decision 128). The coach web app and `/go` have
the dense, Linear-style look (decisions 126, 127) at their usual addresses: the Old pages, the New version and Colours A / B
switches, `?version=` and `?colours=` are gone. **The main website (`marketing/website`) has its own separate look: don't
change it to match the web apps unless asked.** Coach app: Inter, 13 px text, 32 px rows, a quiet side bar (a 48 px icon
column with an Open menu button under 1024 px), a header row with a faint "/ …" breadcrumb and a toolbar row, filter chips,
at most one filled blue main action per page header, a 24 px minimum hit area. `/go`: 15 px text and 44 px taps on a phone,
the coach app's sizes from 1024 px. Colours, font and type are shared in `web/src/dense-tokens.css`; layouts are
`web/src/coach/coach-dense.css` (under `.coach-v2`) and `web/src/go.css` (under `.go`). No migration. Checklists
`docs/testing/coach-web-dense.md`, `docs/testing/go-dense.md`. Earlier:

**On `main` (2026-12-14): the coach web app usability pass** (decision 125). Wide layouts, a Calendar agenda with who's coming, "who is
notified" summaries before Save, Needs you with dates and Hide until tomorrow, a sortable Rowers table with rower tabs and
explained predictions, a Club page with a section index, coach and squad filters with assigned follow-ups, and a Club
overview. Its migration `docs/migrations/2026-12-14-squad-coaches-and-follow-ups.sql` **was run on staging by the user
(2026-12-14)**; it is in `MIGRATIONS` for production. Checklist `docs/testing/coach-web-usability-pass.md` (ends with the keep-or-drop list).
Spec `docs/superpowers/specs/2026-12-14-coach-web-usability-pass-design.md`, plan
`docs/superpowers/plans/2026-12-14-coach-web-usability-pass.md`. The "Powered by Netlify" badge steps are in
`docs/production/web-launch.md`. Earlier:

**On `main` (2026-12-14, branch `claude/wonderful-knuth-680278`): the coach web app** at
rowingpals.com/coach (decision 124). It is everything the iPhone coach version does
(Calendar with the Add menu, practices, weights and mixed sessions, Who's available, register, Attendance, Season, races,
Share week; Boats and crewing; Workouts, results, Share workout, Notepad and notebook; Rowers and a rower's page; Announcements;
Club with members, squads, invitations, verification, challenges, club tests and erg events; Profile) plus **Needs you** (the home)
and **Compare**, in a laptop or iPad browser. `/go` shows a coach a plain **Coach tools** link to `/coach/` (the main website links to it too since decision 134; no
noindex). Writes go only through the database functions the iPhone calls; predictions run in a Web Worker. **Stays in the iPhone
app:** scanning, alerts settings, the helper-text switch (the iPhone stores it on the device), profiles for members who don't row,
live updates, the metres/km setting. **Must be run on staging first:** `docs/migrations/2026-12-14-coach-entered-bests.sql` (coach-entered
test scores; already in `MIGRATIONS`; section 3.0 of the checklist), and the staging Redirect URL `https://rowingpals.com/coach/`
(`docs/production/web-launch.md`; production too at launch). One checklist, `docs/testing/coach-web-app.md` (Before you start,
the consolidated keep-or-drop list, Not on the web, a section per phase, and section 6, a whole week with no iPhone). Spec
`docs/superpowers/specs/2026-12-13-coach-web-app-design.md`, plan `docs/superpowers/plans/2026-12-13-coach-web-app.md`. Earlier:

**Phone-tested by the user, 2026-12-13: all passed.** Every checklist from the WhatsApp/web page, edit posts, library
tests, erg photos and turns, iPhone Duo, coach Calendar month, race-graphic boats, rower Calendar and weights, first-run
tour, club verification, private posts, minimum age, sign-up emails, automatic leaderboards and predictions; Google sign-in
on the web page works. The combined t45 build, coach version CV1–CV3 and Who's available by group were tested too (2026-12-13): no phone tests are open.
The "waits on" notes below are history.

**On `main` (2026-12-13): Who's available by group, boats inside the practice** (decision 123). Who's available
shows the week by group (senior men / senior women / novice men / novice women, each opening and closing) above At a
glance, and lists only who can come under the picked practice, with a COX pill. Boats planned for a practice now show
inside it on the coach and rower Calendars, the share picture and the web page, never as a second item
(`PracticeFold`). No migration. Phone checklist `docs/testing/whos-available-by-group.md`. Earlier:

**On `main` (2026-12-13): the coach's Calendar month like the rower's** (decision 122). On the phone the coach's
Calendar is the rower's month with the chosen week opened into chips, each with a green tick and how many said
Available; races show how many can race. The Duo keeps its full-screen month. No migration. Phone checklist
`docs/testing/coach-calendar-month.md`. Earlier:

**Merged into `main` (2026-12-13, branch `t48-whatsapp-web`): WhatsApp share picture and the rower web page**
(decision 110). Coach Calendar → Share week and a workout → Share workout make a picture for the WhatsApp group; `web/`
is the page at rowingpals.com/go where rowers without an iPhone answer Available / Can't, Can you race? and check in. The
Edge Functions' CORS change is deployed to staging (2026-11-20), not production. rowingpals.com (Netlify site
`earnest-lokum-3b10a8`) builds with the production Supabase variables since 2026-12-16; it builds from `main` (checked 2026-12-14; `/go` and `/coach` are live
there, see the note at the top of `docs/production/web-launch.md`). Phone checklist
`docs/testing/whatsapp-share-and-web.md`. Earlier:

**On `main` (2026-12-13): photos swipe with dots** (decision 121). Post, feed card and full-screen viewer swipe
between every photo (`PostPhotoPager`, `PageDots`); the small photos row under a post is gone. Not on a checklist, at the
user's wish. Earlier:

**Merged into `main` (2026-12-13, branch `t49-erg-photos-turns`): Edit post, photos in order, intervals asked on Review**
(decisions 119, 120). Edit post from the ⋯ menu (Review over the post, Save post, asks before leaving with changes;
needs `docs/migrations/2026-12-11-edit-posts.sql` run on staging, already in `MIGRATIONS`); a workout's screens order
themselves (`ScreenOrder`); reps posted only when every one is there, with Rep splits to check on Review; every joined
screen's photo kept and zoomable on the post; EDITED tag on changed numbers; Who rowed fixes. Intervals are found from
the title, a rest row ("r700") or reps of one distance, whatever order the photos are added, and Review asks
"intervals or one piece?" on every photographed piece; an interval total is never a test or event time. Phone checklist
`docs/testing/edit-posts-and-rep-order.md` (decision 120 is not on a checklist, at the user's wish). Staging data fix
for old library posts: `docs/testing/2026-12-13-rank-library-posts.sql`. Earlier:

**Merged into `main` (2026-12-12, branch `t50-iphone-duo-wide`, which also carried `t49-erg-photos-turns`): iPhone Duo wide
layouts** (decision 118, revised 2026-12-12 to "keep side-by-side, drop extras"). The phone's app, side by side and
bigger: Feed beside the open post, Rankings tests beside the board (Challenges two across), Profile in two columns,
rower Calendar beside the opened practice; for coaches Rowers and Workouts as list + detail, the Calendar month filling
the screen with the phone's own markers and today and tomorrow beside it, and Boats as the boats list beside the phone's
boat page, drawn bigger (an eight still scrolls sideways). Forms are capped and centred, Settings goes two columns. The
tab bar stands upright in the right-hand strip on the Duo, open and folded (`TabBarPlacement`); other iPhones keep the
bottom bar, and an ordinary iPhone on its side keeps the phone layouts (wide needs that strip too). The folded layout is unchanged apart from the 2k under each seat name. The first version's extras (boat band,
drag between boats, one Save, chips, "You #N", extra board columns, Profile "More") were removed. No migration. Phone
checklist `docs/testing/iphone-duo-wide-layouts.md` (needs an iPhone Duo; the bottom-bar and folded-phone checks also run
on any iPhone). Spec `docs/superpowers/specs/2026-12-11-iphone-duo-wide-layouts-design.md` (section "Revision,
2026-12-12"), plan `docs/superpowers/plans/2026-12-12-iphone-duo-revision.md`. Earlier:

**On `main` (2026-12-04): the rower's Calendar as a month with your week opened, and weights / mixed sessions**
(decisions 115, 116). Rowers get a month card with today's week opened into chips (time, kind, your answer), tap a
day to open its week, and the picked day below with Available · Can't. Coaches make a **Weights session** or a
**Mixed session** (exercises, erg pieces, rounds) from + New and Calendar → Add; rowers see the plan on the practice.
Waits on running `docs/migrations/2026-12-04-weights-mixed-sessions.sql` on staging (already in `MIGRATIONS`) and the
phone checklist `docs/testing/rower-calendar-and-weights.md`. Coach Calendar versions come next. Earlier:

**On `main` (2026-12-04): boats like the World Rowing race graphics, to scale** (decision 113): every boat with
names (Feed, Boats tab, saved boats, a session's boats) is drawn top down on open water at one scale with the crew
balanced, athlete tags under it; since decision 114 the crewing screen draws it too, larger, with its seat buttons in two
staggered rows under the water. Canvas board *Boats like the World Rowing race graphics · option A to scale*; phone
checklist `docs/testing/race-graphic-boats.md` (section 5 for crewing).

**Merged into `main` with t50 (2026-12-12; built 2026-11-26 on `t49-erg-photos-turns`): erg photos and rowing in turns** (decisions 111, 112). Built: several library photos at once from Log; joined monitor screens keep their photos (continuous pieces join too) plus a manual "Same workout as the piece above"; a sideways photo strip and zoomable full-screen viewer on Review; interval reps as a table on the feed card and the post; and rowing in turns (Review → Rowed in turns → who rowed and in what order, Move to… any piece → one post per rower via `post_turns_session`, a `turns_post` alert, and Check your splits). Still waits on the staging steps (both migrations in `docs/migrations/2026-11-26-*.sql`, `delete-account` and `send-push` deployed to staging 2026-12-13, v8 and v15) and the phone checklist `docs/testing/erg-photos-and-turns.md`, which comes first because the feed fails to load until the erg-photos migration has run. Plan: `docs/superpowers/plans/2026-11-26-erg-photos-and-rowing-in-turns.md`. Also on this branch (decision 117, 2026-12-11): library monitor photos count as tests and on leaderboards, typed-in "Your bests" go on the test boards marked ENTERED (migration `docs/migrations/2026-12-11-entered-bests.sql`, not yet run on staging), reps only on the post and never more than the total allows, and the date posted on the post. Checklist `docs/testing/library-tests-and-entered-bests.md`.

**App Store launch (2026-11-19):** step-by-step in `docs/production/app-store-launch.md`. Done in code: privacy
manifest (`PrivacyInfo.xcprivacy`), the Sensitive Content Analysis entitlement (photo filtering now really runs), and
`docs/production/production-setup.sql`, built by `scripts/build-production-sql.sh` from `docs/schema.sql` plus every
migration from 2026-10-16 on. **Production Supabase exists (Rowing-Pals-Prod, set up 2026-12-15)** and `Release.xcconfig` points at it; rowingpals.com (`/go` and `/coach`)
has used it too since 2026-12-16, so test web changes locally (`npm run dev`, `npm run dev:coach`: staging) before pushing. Version 1.0 (5) went to App Review on 2026-12-16. **Every new migration must be added to `MIGRATIONS` in that script and also run on production** (staging first).

**On `main` (2026-11-19): the first-run tour** (decision 109) — five cards over the tab bar for rowers and
for coaches, starting once while helper text is on, replayed from Settings → Help. Checklist `docs/testing/first-run-tour.md`. Earlier:

**On `main` (2026-11-17): in-app club verification for admins** (decision 108, migration run on staging; `piero` is the
staging admin), **restyled sign-up/reset emails** and why sign-up emails don't arrive (`docs/testing/sign-up-emails.md`:
Confirm email was off on staging then, and is on as of 2026-11-23; Resend SMTP is already set up), **minimum age 13** (decision 107, migration run on staging; checklist `docs/testing/minimum-age.md`;
website Terms/Privacy updated but not yet uploaded), **private posts** (decision 106, migration run on staging; checklist `docs/testing/private-posts.md`),
and Settings, Profile and Review session split into small views after Settings crashed the iPhone (`ScreenStackDepthTests`
fails any screen past 700 KB of stack — build screens from small `View` structs, not deep `some View` helpers). Earlier:

**Merged into `main` and pushed (2026-11-13): the combined build** (was branch `t45-combined-test`). Also in it: automatic
leaderboards (decision 104, migration run on staging), Pace Engine v1.7 predictions from every erg post (105) and the Log
camera fix (Together after a one-camera session, tested on the phone). Phone checklists still open:
`docs/testing/automatic-leaderboards.md`, `docs/testing/predictions-every-post.md`. The build holds — grouped rows and no gradients (decisions 99–101) with helper text, open clubs and the optional selfie (98),
the legal wording and full delete account (102), one-at-a-time photos (103), the website's Privacy/Terms/Support pages
and the App Store art. Uploaded as TestFlight RP Beta 1.0 (3) on 2026-11-09, with `delete-account` v5 deployed to
staging; phone tests in `docs/testing/combined-t45.md`. Earlier:

**The coach notepad** (decision 96): phases NP1–NP4 and editing land sessions (decision 97) passed the phone tests
and are merged into `main` (2026-11-05); general checklist `docs/testing/note-taking.md`. Canvas boards `CoachNotepad…`, `CoachNotebook…` and
`RowerCoachScores…` in `docs/design/v4/`. Earlier:

**The coach version** (decisions 67–70): phases CV1–CV3 in `docs/design/coach-version-build-plan.md`, on branch
`t41-coach-version`. CV1 (the coach's own app shell), CV2 (Calendar and attendance) and CV3 (Boats and water sessions) are built, waiting on the phone tests. Earlier:

Coaching and the v4 canvas: a catch-up phase, then coaching Phases 1–3 in `docs/design/coaching-build-plan.md`. Earlier:

Implementing the v2 redesign in phases. Status and the remaining order are in
`docs/design/v2-build-plan.md`; screens and components are in
`docs/design/rowing-pals-redesign-handoff-v2.md`. The prototype is a design reference, not a spec to copy literally. Where it differs
from `docs/design/v2-decisions.md`, the decisions file wins. Anything the prototype shows
that is not covered there is a placeholder: confirm with the user before building it.
