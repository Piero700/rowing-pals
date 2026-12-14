# Coach web app usability pass Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A "New version" of the coach web app (rowingpals.com/coach) that uses the whole window and fixes the external
usability review's findings, switchable against today's version on the same data.

**Architecture:** A version switch (localStorage, `?version=` per tab) picks between today's page components and new
`…V2` components; every new layout rule lives under a `.coach-v2` class the shell sets only in the new version. Pure
model functions (`*.ts`, unit-tested) feed thin React pages; writes go only through database functions, three new ones
plus two tables in one migration.

**Tech Stack:** React, React Router, Vite, TypeScript, Vitest + Testing Library, Supabase (Postgres, RLS, RPC).

**Spec:** `docs/superpowers/specs/2026-12-14-coach-web-usability-pass-design.md` (approved 2026-12-14, decision 125).
Code in `web/src/coach/`.

## Global Constraints

- The old version looks and behaves exactly as today: every existing test passes **unchanged**; nothing in an old page
  renders differently. A shared component may gain new-version content only behind `useVersion().version === "new"`,
  with a test that the old render lacks it.
- Every new layout rule is scoped under `.coach-v2` (set on `.coach-shell` only in the new version).
- Design tokens only (`web/src/tokens.css`, `web/src/coach/coach.css` vars, `web/src/coach/tokens.ts`); no literal
  colours, sizes or spacing in components. Media-query widths are literals in CSS mirrored by constants in
  `coach/tokens.ts`: `PANEL_STACK_PX = 1200`, `PANEL_OVERLAY_PX = 900`.
- Every numeral uses the `.num` class (tabular figures). UK English copy. No gradients. 44 px minimum targets
  (`--row-height`). Accent jobs: brand `#91B8FF` interactive, rank `#EFC37C`, success `#78D7AC`, records `#C6ADFF`,
  error for destructive only.
- The one "doesn't apply" dash is the em dash "—"; the new version never shows the en dash "–" for a missing value.
- Writes only through database functions; the new tables have RLS (club members read; writes only via the functions).
- Test names are camelCase sentences, as in the existing suite. Run tests from `web/`: `npx vitest run <path>`; whole
  suite `npm test`; type check and build `npm run build:site`.
- Commit by path, message ending `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; never commit
  `Package.resolved`, `.agents/`, `.codex/`, `AGENTS.md`.

## Review Focus

1. **A coach with "New version" on opens a deep link in a fresh tab** (`/coach/rowers/abc/tests?version=new`) → the new
   page, opened on the Tests tab; with no param the stored choice wins. (Task 1 and Task 9 tests.)
2. **A club with no squad coaches yet picks "Coach: Me"** → everything shows, plus the line "Pick the squads you coach in
   Club → Squads"; never an empty page. (Task 12 test.)
3. **A cox, or a rower with no category or gender** → shows with COX or under "Not set", never dropped from who's coming
   or the overview counts. (Task 5 and Task 13 tests.)
4. **A week with no sessions, a practice with nobody invited, a series of one practice** → the agenda says "Nothing on",
   counts read "0", the summary says "1 practice"; never "NaN", "Infinity" or a blank. (Tasks 4, 5, 6 tests.)
5. **A narrow window (under 900 px) with a panel open** → the panel covers the page, focus moves into it, Escape and the
   browser's back close it and focus returns to what opened it. (Task 2 test.)

---

### Task 1: The version switch

**Files:**
- Create: `web/src/coach/version/versionStore.ts`, `web/src/coach/version/VersionContext.tsx`,
  `web/src/coach/version/ByVersion.tsx`
- Modify: `web/src/coach/shell/CoachShell.tsx` (wrap in `VersionProvider`; `className={"coach-shell" + (version ===
  "new" ? " coach-v2" : "")}`), `web/src/coach/shell/SideBar.tsx` (switch + pill in the footer above the profile link)
- Test: `web/src/coach/version/versionStore.test.ts`, `web/src/coach/version/VersionContext.test.tsx`

**Interfaces:**
- Produces: `type CoachVersion = "old" | "new"`; `readVersion(search: string): CoachVersion`;
  `storeVersion(v: CoachVersion): void`; `VersionProvider`; `useVersion(): { version: CoachVersion; setVersion(v:
  CoachVersion): void }`; `<ByVersion old={ReactNode} new={ReactNode} />`.
- Storage: localStorage key `rp.coach.version` (`old` | `new`, default `old`); sessionStorage key `rp.coach.version.tab`
  written when the address carries `?version=old|new`. Order: query param → sessionStorage → localStorage → `old`.
  `storeVersion` writes localStorage and removes the sessionStorage key. Both wrapped in try/catch like
  `needs/dismissals.ts` (private mode must not throw).

- [ ] **Step 1: Write the failing tests**

```ts
it("startsOnTheOldVersion", () => expect(readVersion("")).toBe("old"));
it("aQueryParamWinsAndIsKeptForTheTab", () => {
  storeVersion("old");
  expect(readVersion("?version=new")).toBe("new");
  expect(readVersion("")).toBe("new"); // same tab, param gone after navigating
});
it("storingAChoiceClearsTheTabOverride", () => { readVersion("?version=new"); storeVersion("old"); expect(readVersion("")).toBe("old"); });
it("ignoresAnUnknownParam", () => expect(readVersion("?version=beta")).toBe("old"));
it("survivesStorageThatThrows", () => { /* stub Storage.prototype.getItem to throw */ expect(readVersion("")).toBe("old"); });
```
VersionContext test: `CoachShell` with the switch off has no `.coach-v2`; clicking the side bar switch named "New
version" adds `.coach-v2` and the pill reads "New"; `<ByVersion>` renders the matching child.

- [ ] **Step 2: Run** `npx vitest run src/coach/version` — expect FAIL (modules missing).
- [ ] **Step 3: Implement** the store, the context (state initialised once from `readVersion(location.search)`),
  `ByVersion`, the shell class and the side bar switch (`role="switch"`, `aria-checked`, label "New version", pill
  "Old" / "New"; on the narrow icon side bar the label is visually hidden like the nav labels).
- [ ] **Step 4: Run** `npx vitest run src/coach/version src/coach/shell` and `npm test` — PASS, old tests untouched.
- [ ] **Step 5: Commit** `Coach web: New version switch (decision 125)`.

### Task 2: Wide layout and the list + panel frame

**Files:**
- Create: `web/src/coach/shell/ListPanel.tsx`, `web/src/coach/shell/useWindowWidth.ts`
- Modify: `web/src/coach/coach.css` (a `/* New version (decision 125) */` block), `web/src/coach/tokens.ts`
- Test: `web/src/coach/shell/ListPanel.test.tsx`

**Interfaces:**
- Produces: `useWindowWidth(): number`; `<ListPanel list={ReactNode} panel={ReactNode | null} panelLabel={string}
  onClose={() => void} />`. Mode from window width: `>= PANEL_STACK_PX` side by side (list grows, panel
  `--wide-panel`); `>= PANEL_OVERLAY_PX` panel under the list; below, the panel is a dialog over the page
  (`role="dialog"`, `aria-label={panelLabel}`, a "Back" button, focus moved in, Escape and `popstate` call `onClose`,
  focus returned to the element focused before it opened).
- CSS tokens (coach.css `:root`): `--wide-panel: 440px`, `--wide-list: 480px`, `--wide-gap: var(--space-5)`,
  `--wide-page-margin: var(--space-5)`. Under `.coach-v2`: `.coach-main { max-width: none; padding-inline:
  var(--wide-page-margin) }`; `.cal-wide` right column uses `--wide-panel`; `.ny-week` max lifts to `--wide-panel`;
  `.reg-page` and `.np-page` caps lift; editors (`.pe-page`) stay at `--pe-max-width`, centred.

- [ ] **Step 1: Write the failing tests**: side by side at width 1400 (both regions, no dialog); stacked at 1000 (panel
  after list in DOM order, no dialog); overlay at 800 (`getByRole("dialog", { name: "Rower" })`, focus inside, Escape
  calls `onClose`, `window.dispatchEvent(new PopStateEvent("popstate"))` calls `onClose`, focus returns to the opener);
  `panel={null}` renders only the list at every width.
- [ ] **Step 2: Run** `npx vitest run src/coach/shell/ListPanel.test.tsx` — FAIL.
- [ ] **Step 3: Implement** the hook, `ListPanel` and the CSS block.
- [ ] **Step 4: Run** the test and `npm test` — PASS.
- [ ] **Step 5: Commit** `Coach web: wide layout and list + panel frame for the new version`.

### Task 3: Numbers say what they count

**Files:**
- Create: `web/src/coach/shared/display.ts`
- Test: `web/src/coach/shared/display.test.ts`

**Interfaces:**
- Produces: `type MissingReason = "none" | "notRecorded" | "na"`; `countText(n: number, one: string, many?: string):
  string`; `kmText(metres: number): string`; `partsText(n: number, of: number, since?: Date): string`;
  `missingText(reason: MissingReason, what?: string): string`; `periodText(from: Date, to: Date): string`.

- [ ] **Step 1: Write the failing tests** (exact copy):

```ts
expect(countText(1, "session")).toBe("1 session");
expect(countText(0, "session")).toBe("0 sessions");
expect(countText(2, "boat", "boats")).toBe("2 boats");
expect(kmText(42_500)).toBe("42.5 km");
expect(kmText(0)).toBe("0 km");
expect(kmText(60_000)).toBe("60 km");
expect(partsText(9, 11, new Date(2026, 11, 1))).toBe("82% · 9 of 11 since 1 Dec");
expect(partsText(0, 5)).toBe("0% · 0 of 5");
expect(partsText(0, 0)).toBe("No sessions yet");          // nothing to count is not 0%
expect(missingText("none", "erg posts")).toBe("No erg posts yet");
expect(missingText("none")).toBe("Nothing yet");
expect(missingText("notRecorded")).toBe("Not recorded");
expect(missingText("na")).toBe("—");
expect(periodText(new Date(2026, 10, 1), new Date(2026, 11, 14))).toBe("1 Nov–14 Dec");
expect(periodText(new Date(2026, 11, 3), new Date(2026, 11, 10))).toBe("3–10 Dec");
```
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement** (percent rounds half away from zero with `roundHalfAway` from
  `rules/coachingRules.ts`). **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `Coach web: display helpers for counts, parts, periods and missing values`.

### Task 4: Calendar V2: the week agenda and the Week | Month toggle

**Files:**
- Create: `web/src/coach/calendar/v2/weekAgenda.ts`, `web/src/coach/calendar/v2/CalendarPageV2.tsx`,
  `web/src/coach/calendar/v2/WeekAgenda.tsx`, `web/src/coach/calendar/v2/calendarViewStore.ts`
- Modify: `web/src/coach/shell/CoachShell.tsx` (`/calendar` and `/calendar/:day` use `<ByVersion old={<CalendarPage
  …/>} new={<CalendarPageV2 …/>} />`; `InCalendarSlot` renders `CalendarPageV2` in the new version)
- Test: `web/src/coach/calendar/v2/weekAgenda.test.ts`, `web/src/coach/calendar/v2/CalendarPageV2.test.tsx`

**Interfaces:**
- Consumes: `loadMonth`, `loadNextWeek`, `counts`, `rowerGroupOf`, `weekStart`, `dayLabel`, `time` (existing);
  `ListPanel` (Task 2); the panel is `null` until Task 5.
- Produces: `type AgendaSession = { id: string; kind: "practice" | "land" | "water" | "event"; start: Date | null; title:
  string; coming: number; cant: number; noAnswer: number; groups: Record<RowerGroup, number>; boats: string[];
  cancelled: boolean }`; `type AgendaDay = { day: Date; isToday: boolean; sessions: AgendaSession[] }`;
  `weekAgenda(from: Date, data: Awaited<ReturnType<typeof loadMonth>>, today: Date): AgendaDay[]` (7 days from `from`;
  `groups` counts those answering going, by `rowerGroupOf`, `notSet` included); `nextSessionId(days: AgendaDay[], now:
  Date): string | null`; `readCalendarView(): "week" | "month"` and `storeCalendarView(v)` (localStorage
  `rp.coach.calendarView`, default `week`).
- Page: today's head (Calendar, Share week, Who's available, Attendance, Add) plus a two-segment control "Week | Month";
  in Week, "Previous week · This week · Next week". Week = `WeekAgenda`: seven day rows from the club's week start, each
  session one row (time, kind icon, title, `✓N ✕N ?N` in `.num`, group pills SM SW NM NW with counts, boat names); today
  marked as in `MonthCard`; an empty day reads "Nothing on". Month = the existing `MonthCard`, its cells taller under
  `.coach-v2` and listing each session "06:30 Water ✓13". The picked session is in the address
  (`/calendar/:day?session=<id>`), default `nextSessionId`.

- [ ] **Step 1: Write the failing tests**: `weekAgenda` builds 7 days from the given Monday; a Tue 06:30 practice with
  audience 16, 12 going (2 of them coxes in senior men), 2 cant, 2 unanswered gives `coming 12, cant 2, noAnswer 2`,
  coxes counted in `seniorMen`; a rower with no gender lands in `notSet`; an empty week gives 7 days of `sessions: []`;
  a cancelled practice has `cancelled: true` and counts 0; `nextSessionId` picks the first session starting at or after
  now, else `null`. Page: the new version shows "Week" pressed and 7 day rows; "Month" shows the grid and is remembered
  across a remount; the old version still renders today's `CalendarPage`.
- [ ] **Step 2–4:** run (FAIL), implement, run the tests and `npm test` (PASS).
- [ ] **Step 5: Commit** `Coach web: new Calendar opens on the week, with a Month toggle`.

### Task 5: Calendar V2: who's coming beside the week

**Files:**
- Create: `web/src/coach/calendar/v2/whosComing.ts`, `web/src/coach/calendar/v2/SessionPanel.tsx`
- Modify: `web/src/coach/calendar/v2/CalendarPageV2.tsx` (panel = `SessionPanel` for the picked session)
- Test: `web/src/coach/calendar/v2/whosComing.test.ts`, `web/src/coach/calendar/v2/SessionPanel.test.tsx`

**Interfaces:**
- Produces: `type ComingRow = { id: string; name: string; mark: "going" | "cant" | "none"; reason: string | null; cox:
  boolean }`; `whosComing(audience: Set<string>, responses: PracticeResponse[], members: ClubMember[]):
  Record<RowerGroup, ComingRow[]>` (each list ordered going, none, cant, then by name; members outside the audience left
  out).
- Panel, top to bottom: title and time; plan summary; Edit (the editor route) and Take the register (day today or
  past); "?N not answered" with **Remind the N** (the existing `needs/remind.ts` WhatsApp link) when N > 0; group columns
  Senior men, Senior women, Novice men, Novice women (a fifth "Not set" only when non-empty), each row ✓ / ✕ / ? + name +
  `COX` tag + the reason in faint text; then boats with crews (existing water-session data). Events with
  `asksAvailability` use `EventResponse.canCome` the same way.

- [ ] **Step 1: Write the failing tests**: ordering and grouping; a cox gets `cox: true` in its group; no gender →
  `notSet`; reason "exam" carried; a member outside the audience absent; audience 0 → every group `[]` and the panel
  says "Nobody is invited to this practice" with no Remind button; 2 unanswered → "Remind the 2".
- [ ] **Step 2–4:** run, implement, run + `npm test`.
- [ ] **Step 5: Commit** `Coach web: who's coming, by group, beside the new Calendar`.

### Task 6: Say who gets notified before Save / Post

**Files:**
- Create: `web/src/coach/calendar/notifySummary.ts`, `web/src/coach/calendar/NotifySummary.tsx`
- Modify: `web/src/coach/calendar/PracticeEditor.tsx`, `web/src/coach/calendar/SeriesChoice.tsx` (optional `summary?:
  string` rendered above the choices), `web/src/coach/announcements/AnnouncementEditor.tsx` — each shows the summary only
  when `useVersion().version === "new"`
- Test: `web/src/coach/calendar/notifySummary.test.ts`, new describe blocks in `PracticeEditor.test.tsx` and
  `AnnouncementEditor.test.tsx` (existing cases untouched)

**Interfaces:**
- Produces: `seriesDates(first: Date, until: Date): Date[]` (weekly, inclusive of `until`'s day; `[first]` when until
  is before first); `practiceNotifySummary(p: { remind: boolean; rowers: number; squadNames: string[]; day: Date;
  start: string; repeats: boolean; repeatUntil: Date | null }): string`; `changeNotifySummary(c: { action: "change" |
  "cancel"; practices: number; rowers: number; remind: boolean }): string`; `announcementNotifySummary(a: { alert:
  boolean; rowers: number }): string`.
- Copy (exact): `Notifies 14 rowers (SM squad, SW squad) · Tue 15 Dec 06:30 · every Tuesday until 30 Mar (16
  practices)`; whole club → `(whole club)`; one practice → `Notifies 1 rower (whole club) · Tue 15 Dec 06:30`; off →
  `No one is notified`; `Changes 9 practices · notifies 14 rowers`; `Cancels 1 practice · notifies 14 rowers`; with
  remind off the change/cancel copy ends `· no one is notified`; announcement `Notifies 27 rowers now` / `No one is
  notified`. Rower counts: practices use the existing `audienceCount`; announcements the club's rowing members
  (`loadMembers`). "This and the rest of the series" counts `seriesDates(this day, the series' last day).length`.

- [ ] **Step 1: Write the failing tests**: the copy above; `seriesDates(Tue 15 Dec 2026, Tue 30 Mar 2027)` has 16
  dates; the editor in the old version has no `.notify-summary`; in the new version it sits directly above Save and
  reads `No one is notified` after "Remind rowers" is switched off.
- [ ] **Step 2–4:** run, implement, run + `npm test`.
- [ ] **Step 5: Commit** `Coach web: say who is notified before saving, posting or cancelling (new version)`.

### Task 7: Needs you V2

**Files:**
- Modify: `web/src/coach/needs/needsYouRules.ts` (optional `aboutDay?: Date` and `openSince?: Date | "never"` on
  `NeedLine`, set by each builder; the old page ignores them)
- Create: `web/src/coach/needs/needsContext.ts`, `web/src/coach/needs/v2/NeedsYouPageV2.tsx`
- Modify: `web/src/coach/shell/CoachShell.tsx` (`/` by version)
- Test: `web/src/coach/needs/needsContext.test.ts`, new cases in `needsYouRules.test.ts`,
  `web/src/coach/needs/v2/NeedsYouPageV2.test.tsx`

**Interfaces:**
- Per kind (spec answer 3): `notAnswered` → `aboutDay` = the rower's first unanswered practice, `openSince` = start of
  the planning week; `comingLess` / `notFaster` → `openSince` = period start (`today − 27 days`); `notCrewed` /
  `boatUnfinished` → `aboutDay` = the session's day; `noErgPosts` → `openSince` = last erg post date or `"never"`. Keys
  unchanged (`kind:id`).
- Produces: `lineContext(line: NeedLine, today: Date): { when: string | null; since: string | null }` — `when`
  `Tue 15 Dec 06:30 water` when time and kind are known, else `Tue 15 Dec`; `since` `today`, `since Sun` (1–6 days ago),
  `since 3 Nov` (older), or `no erg posts ever`.
- Page = today's content in the new layout; each row adds a faint `when · since` line; the ✓ button's visible label is
  `Hide until tomorrow`, its `title` and `aria-label` `Hides this line on this browser until tomorrow; it doesn't fix
  it`; the fix button stays the primary action. Filters and assignees come in Task 12.

- [ ] **Step 1: Write the failing tests**: each kind's fields and the `lineContext` copy with `today` = Mon 14 Dec 2026;
  page: the label and tooltip; hiding still goes through `dismissals` (line gone, "Done today: 1" with Undo).
- [ ] **Step 2–4:** run, implement, run + `npm test`.
- [ ] **Step 5: Commit** `Coach web: Needs you says when and since, and what ✓ does (new version)`.

### Task 8: Rowers V2: sortable table beside the rower

**Files:**
- Create: `web/src/coach/rowers/v2/rosterTable.ts`, `web/src/coach/rowers/v2/RowersPageV2.tsx`,
  `web/src/coach/rowers/v2/RosterTable.tsx`
- Modify: `web/src/coach/shell/CoachShell.tsx` (`/rowers/*` by version)
- Test: `web/src/coach/rowers/v2/rosterTable.test.ts`, `web/src/coach/rowers/v2/RowersPageV2.test.tsx`

**Interfaces:**
- Consumes: the roster data `RowersPage` loads today, `improved()` from `compare/compareRules.ts`, Task 3, `ListPanel`.
- Produces: `type RosterColumn = "name" | "group" | "side" | "predicted2k" | "change" | "attendance" | "ergKm" |
  "answered"`; `type RosterRow = { id: string; name: string; group: RowerGroup; side: string | null; cox: boolean;
  predicted2kMs: number | null; changeSeconds: number | null; attendance: { attended: number; set: number }; ergM:
  number; hasErgPosts: boolean; answered: boolean | null }`; `sortRoster(rows: RosterRow[], by: RosterColumn, dir:
  "asc" | "desc"): RosterRow[]` (nulls last in both directions, ties by name).
- Headings with unit and period: `Rower`, `Group`, `Side`, `Predicted 2k`, `Change · 4 wks (s/500m)`, `Attendance · 4
  wks`, `Erg km · 4 wks`, `Answered next week`. Cells: attendance `partsText`, km `kmText`, a cox's predicted 2k and
  change `—`, no erg posts `missingText("none", "erg posts")`. A row click opens Task 9's page in the panel at
  `/rowers/:id`; today's squad filter and "Squads" link stay above the table.

- [ ] **Step 1: Write the failing tests**: every column sorts both ways with nulls last; ties by name; the new version
  shows the eight headings and opens the panel on a row click (address `/rowers/<id>`); the old version renders today's
  list.
- [ ] **Step 2–4:** run, implement, run + `npm test`.
- [ ] **Step 5: Commit** `Coach web: Rowers as a sortable table beside the rower (new version)`.

### Task 9: Rower page tabs and explained predictions

**Files:**
- Create: `web/src/coach/predictions/explainPrediction.ts`, `web/src/coach/rowers/v2/RowerPageV2.tsx`,
  `web/src/coach/rowers/v2/PredictionExplainer.tsx`
- Modify: `web/src/coach/compare/SquadTable.tsx` (in the expanded `Breakdown`, new version only, the explanation line)
- Test: `web/src/coach/predictions/explainPrediction.test.ts`, `web/src/coach/rowers/v2/RowerPageV2.test.tsx`

**Interfaces:**
- Consumes: `Prediction` (`paceEngine/prediction.ts`: `confidenceScore`, `anchor`), the rower's `history:
  SessionInput[]`, `historyDays` (`predictions/predictionHistory.ts`), Task 3 `periodText`.
- Produces: `type PredictionExplanation = { pieces: number; from: Date | null; to: Date | null; band: ConfidenceBand;
  rough: boolean; sessionIds: string[] }`; `explainPrediction(p: Prediction, history: SessionInput[], today: Date):
  PredictionExplanation` (pieces = erg sessions in `history` within `historyDays` of `today`; `rough` for `Low`,
  `Population Estimate`, `Insufficient Data`); `explanationText(e): string` → `From 6 pieces, 1 Nov–14 Dec · High
  confidence`, `From 2 pieces, 3–10 Dec · rough guess`, zero → `No erg pieces in the last 90 days`.
- Tabs `Overview · Training · Tests · Notes` as links `/rowers/:id`, `/rowers/:id/training`, `/rowers/:id/tests`,
  `/rowers/:id/notes` (`aria-current="page"` on the active). Overview: identity, flag cards, week stats with attendance
  `partsText`, predicted 2k + `PredictionExplainer`. Training: weekly volume, zone mix, effort trend, posts. Tests: tests
  card, entered scores, "Add a test score". Notes: the rower's notebook entries (what `NotebookRowerPage` reads) and a
  link to that page. `PredictionExplainer` expands to the pieces, each linking to its post.

- [ ] **Step 1: Write the failing tests**: counts, band mapping and the three copies; `/rowers/r1/tests` opens on Tests;
  a tab click changes the address; the old version is unchanged.
- [ ] **Step 2–4:** run, implement, run + `npm test`.
- [ ] **Step 5: Commit** `Coach web: rower page tabs and predictions that say what they're from (new version)`.

### Task 10: Club V2: section index, two columns, owner things apart

**Files:**
- Create: `web/src/coach/club/v2/ClubPageV2.tsx`
- Modify: `web/src/coach/club/MembersSection.tsx`, `web/src/coach/club/ClubDetailsSection.tsx` (optional prop
  `ownerActions?: "inline" | "hidden"`, default `"inline"` = today), `web/src/coach/shell/CoachShell.tsx` (`/club` by
  version)
- Test: `web/src/coach/club/v2/ClubPageV2.test.tsx`

**Interfaces:**
- Page: a section index (links `#details`, `#squads`, `#members`, `#season`, `#tests`; labels Details, Squads, Members
  and roles, Season, Tests and challenges) on the left; the sections as grouped cards in two columns at
  `>= PANEL_STACK_PX`; last, heading "Owner only" (owner only) with a card edged in the error colour holding
  Verification, Hand over ownership and Delete club, each with its consequence: "The new owner runs the club; you stay
  as a co-owner." / "Deletes the club, its squads, calendar and boats for everyone. This can't be undone." Existing
  confirm dialogs reused; sections render with `ownerActions="hidden"`.

- [ ] **Step 1: Write the failing tests**: index links target ids that exist; a co-owner sees no "Owner only"; the
  owner sees it once and Members shows no Ownership block; old Club tests untouched.
- [ ] **Step 2–4:** run, implement, run + `npm test`.
- [ ] **Step 5: Commit** `Coach web: Club page with a section index and owner actions apart (new version)`.

### Task 11: Migration: squad coaches and follow-up assignments

**Files:**
- Create: `docs/migrations/2026-12-14-squad-coaches-and-follow-ups.sql`, `web/src/coach/club/coachingTeamService.ts`
- Modify: `scripts/build-production-sql.sh` (append to `MIGRATIONS`), `docs/production/production-setup.sql`
  (regenerated by the script)
- Test: `web/src/coach/club/coachingTeamService.test.ts` (fake client, as in `clubService.test.ts`)

**Interfaces:**
- SQL (house-style header comment, `begin; … commit;`, safe to run again):
  - `squad_coaches (squad_id uuid references squads(id) on delete cascade, coach_id uuid references profiles(id) on
    delete cascade, primary key (squad_id, coach_id))`.
  - `follow_up_assignments (club_id uuid references clubs(id) on delete cascade, item_key text not null, coach_id uuid
    references profiles(id) on delete cascade, assigned_by uuid references profiles(id) on delete set null, assigned_at
    timestamptz not null default now(), primary key (club_id, item_key))`.
  - RLS on both: select for members of the same club; no insert, update or delete policies.
  - `set_squad_coaches(p_squad_id uuid, p_coach_ids uuid[]) returns void` (`security definer`, `set search_path =
    public`): caller owner or co_owner of the squad's club; every id a profile in that club with `is_coach`; replaces
    the squad's rows.
  - `assign_follow_up(p_club_id uuid, p_item_key text, p_coach_id uuid) returns void`: caller owner or co_owner; coach
    in the club with `is_coach`; upsert on the key, `assigned_by = auth.uid()`.
  - `clear_follow_up(p_club_id uuid, p_item_key text) returns void`: caller owner, co_owner or the assignee.
  - Each raises a readable exception on refusal; `grant execute … to authenticated`. Role checks follow
    `docs/migrations/2026-12-14-coach-entered-bests.sql`.
- Produces (TS): `loadSquadCoaches(client, clubId): Promise<Map<string, string[]>>` (squadId → coachIds);
  `setSquadCoaches(client, squadId, coachIds): Promise<void>`; `loadFollowUps(client, clubId): Promise<Map<string, {
  coachId: string; assignedAt: Date }>>`; `assignFollowUp(client, clubId, itemKey, coachId): Promise<void>`;
  `clearFollowUp(client, clubId, itemKey): Promise<void>`. A missing table (migration not run) returns empty maps, not
  an error, so the new pages still load.

- [ ] **Step 1: Write the failing tests**: table and RPC names and params; database errors thrown with their message; a
  `42P01` (undefined table) error from the loads gives empty maps.
- [ ] **Step 2–4:** run, implement the SQL and service, run; `bash scripts/build-production-sql.sh` succeeds and the new
  migration is in its output.
- [ ] **Step 5: Commit** `Coach web: squad coaches and follow-up assignments (migration, not yet run)`.

### Task 12: Coach and squad filters, squad coaches, assigned follow-ups

**Files:**
- Create: `web/src/coach/shared/coachFilter.ts`, `web/src/coach/shared/CoachFilterBar.tsx`,
  `web/src/coach/club/v2/SquadCoachesDialog.tsx`
- Modify: `web/src/coach/needs/v2/NeedsYouPageV2.tsx`, `web/src/coach/calendar/v2/CalendarPageV2.tsx`,
  `web/src/coach/rowers/v2/RowersPageV2.tsx`, `web/src/coach/club/v2/ClubPageV2.tsx` (Squads card: "Coaches" per squad,
  owner and co-owner can edit)
- Test: `web/src/coach/shared/coachFilter.test.ts`, new cases in the three V2 page tests and `ClubPageV2.test.tsx`

**Interfaces:**
- Consumes: Task 11's service.
- Produces: `type CoachFilter = { coach: "all" | "me" | string; squad: "all" | string }`; `squadsInView(f: CoachFilter,
  squadCoaches: Map<string, string[]>, myId: string): Set<string> | null` (null = everything; a coach with no squads
  linked → null; a chosen squad narrows to that squad); `needsPrompt(f: CoachFilter, squadCoaches: Map<string,
  string[]>): boolean` (coach ≠ "all" and the map is empty); `filterRowers`, `filterPractices` (whole-club practices
  always kept), `filterLines` (boat lines always kept; rower lines by the rower's squads). The filter lives in the
  address (`?coach=me&squad=<id>`).
- Bar: "Coach: All / Me / <names>" and "Squad: All / <names>"; when `needsPrompt`, the line "Pick the squads you coach
  in Club → Squads" linking to `/club#squads`.
- Needs you: owners and co-owners get "Assign to…" on each line (a menu of coaches; "Unassign" when assigned); an
  assigned line shows "Assigned to Sam" / "Assigned to you"; your own assigned lines sort first; a former coach shows
  "Assigned to Sam (no longer a coach)".

- [ ] **Step 1: Write the failing tests**: `squadsInView` (all; me with links; me without links → null; a named coach;
  coach plus squad → that squad); `needsPrompt`; whole-club practices and boat lines survive filtering; the prompt line
  shows on an empty map; "Assign to…" only for owner and co-owner.
- [ ] **Step 2–4:** run, implement, run + `npm test`.
- [ ] **Step 5: Commit** `Coach web: coach and squad filters, squad coaches and assigned follow-ups (new version)`.

### Task 13: Club overview

**Files:**
- Create: `web/src/coach/overview/clubOverview.ts`, `web/src/coach/overview/ClubOverviewPage.tsx`
- Modify: `web/src/coach/shell/CoachShell.tsx` (route `/club-overview`, new version only), `web/src/coach/shell/SideBar.tsx`
  (item "Club overview" under Needs you, new version only, icon in `NavIcons.tsx`)
- Test: `web/src/coach/overview/clubOverview.test.ts`, `web/src/coach/overview/ClubOverviewPage.test.tsx`

**Interfaces:**
- Produces: `type OverviewCards = { planned: { practices: number; withBoats: number; emptySeats: number }; coming: {
  bySquad: { squadId: string | null; name: string; answered: number; of: number }[] }; records: { registersTaken:
  number; pastPractices: number; workoutsComplete: number; workouts: number }; attention: { bySquad: { name: string;
  count: number }[]; byCoach: { name: string; assigned: number }[]; unassigned: number; flaggedRowers: number } }`;
  `clubOverview(input: { month: Awaited<ReturnType<typeof loadMonth>>; lines: NeedLine[]; followUps: Map<string, {
  coachId: string }>; squadCoaches: Map<string, string[]>; workouts: …; members: ClubMember[] }, today: Date):
  OverviewCards` (the builder fills `workouts` with the Workouts service's result type) — next 7 days for planned and
  coming; last 7 days for records (past practices not cancelled; a workout is complete when every rower who checked in
  has a result); whole-club practices under "Whole club"; rowers in no squad under "No squad".
- Page: four cards "Sessions planned and crewed", "Who's coming", "Records up to date", "Who needs attention", each
  number a link (Calendar, Who's available, Attendance, Workouts, Needs you with the matching filter);
  `CoachFilterBar` above; starts on "All" until the club has squad coaches, then on "Me" for a coach who isn't owner or
  co-owner.

- [ ] **Step 1: Write the failing tests**: each card's sums on a fixture week (a cancelled practice, a cox, a rower in
  no squad, a workout with one missing result); a club with nothing gives zeros and `partsText(0, 0)` copy; links go to
  the right routes; the route and side bar item are absent in the old version.
- [ ] **Step 2–4:** run, implement, run + `npm test`.
- [ ] **Step 5: Commit** `Coach web: club overview for owners and coaches (new version)`.

### Task 14: Smaller fixes from the review

**Files:**
- Create: `web/src/coach/shared/LoadError.tsx`, `web/src/coach/shared/hintStore.ts`, `web/src/coach/shared/Hint.tsx`
- Modify (new-version branches only): `notepad/NotepadScores.tsx`, `notepad/NotebookPage.tsx`,
  `notepad/NotebookRowerPage.tsx`, `workouts/ResultsPage.tsx`, the boats pages' first mention of rigging and boat type,
  `shell/NavIcons.tsx` and `calendar/CalIcons.tsx` (tokens `--icon-stroke`, `--icon-size` under `.coach-v2`), every
  icon-only button (accessible name + `title`; this part applies to both versions, as it changes nothing visible)
- Test: `web/src/coach/shared/hintStore.test.ts`, `web/src/coach/shared/LoadError.test.tsx`, new-version cases in the
  touched pages' tests

**Interfaces:**
- `<LoadError what="the calendar" onRetry={() => void} />` → "Couldn't load the calendar." + "Try again", inside the
  page so the side bar stays; used by every V2 page.
- `hintsVisible(today: Date): boolean` (records the day in localStorage `rp.coach.hintDays`, an array of `YYYY-MM-DD`;
  true until 7 distinct days are recorded, the 7th included). `<Hint>` renders `.form-notice` text only when visible.
  Copy: "Rigging: how the boat is set up for each seat (stroke side or bow side)." and "Boat type: how many rowers,
  whether it has a cox, and sculling or sweep."
- Notepad / Notebook empty session: "No scores yet for this session" + **Add scores** (`/notepad?workout=<id>`); a "not
  yet" cell links to `/rowers/<id>`. Workouts' "Not yet" chip links to that rower's results row.

- [ ] **Step 1: Write the failing tests**: hint days (6 days visible, 7th visible, 8th hidden; same day twice counts
  once); LoadError copy and retry; new-version empty copy and links; every button in the side bar and Calendar has an
  accessible name.
- [ ] **Step 2–4:** run, implement, run + `npm test`.
- [ ] **Step 5: Commit** `Coach web: empty states, hints, load errors and icon names (new version)`.

### Task 15: Wide pass on the remaining pages, docs, checklist, live check

**Files:**
- Modify: `web/src/coach/coach.css` (`.coach-v2` rules so Workouts, Boats, Compare, Announcements, Who's available,
  Attendance, Register, Notepad and Profile use the window: `SplitView` lists widen to `--wide-list`, tables full width,
  Profile as two columns of grouped cards), `docs/design/v2-decisions.md` (row 125), `CLAUDE.md` (Current focus),
  `docs/production/web-launch.md` (badge)
- Create: `docs/testing/coach-web-usability-pass.md`

- [ ] **Step 1:** add the CSS; run `npm test` and `npm run build:site` — PASS.
- [ ] **Step 2:** find what injects the "Powered by Netlify" badge (`/.netlify/scripts/hud?variant=public` in the served
  HTML; Collaboration tools' heads-up display is already off) from the site's settings and Netlify's docs; write
  click-by-click steps in `web-launch.md`, or "can't be removed on this plan" with the evidence.
- [ ] **Step 3:** decisions row 125 (what was built, the switch, the migration, the first web-only data, and the
  keep-or-drop list of additions: club overview, rower tabs, coach filters and assignments, explained predictions,
  hints); CLAUDE.md Current focus entry; the checklist: section 0 runs the migration on staging (click by click), then
  one section per task 2–14 saying "turn New version on", what to check, what to compare with Old, at 1280, 1920 and
  2560 px wide and on an iPad.
- [ ] **Step 4:** run the coach app locally in the browser pane against staging (the user signs in), turn New version
  on, screenshot Calendar, Rowers, Needs you, Club and Club overview at 1920 and 1280 wide; fix overflow or big empty
  bands.
- [ ] **Step 5: Commit** `Coach web: usability pass docs and checklist (decision 125)`; merge to `main` and push.
