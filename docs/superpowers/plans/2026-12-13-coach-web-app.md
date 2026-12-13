# Coach web app (rowingpals.com/coach) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A coach can run their whole club from a laptop or iPad browser at rowingpals.com/coach: everything the iPhone
coach version does, plus Needs you (the home) and Compare (web only).

**Architecture:** A second entry in the existing `web/` app (React, Vite, TypeScript), built to `dist/coach` beside
`dist/go`, sharing sign-in, tokens and the Supabase client. Every write goes through the database functions the iPhone
calls; every rule the iPhone computes is ported from its Swift file with the Swift tests' cases copied into Vitest.
Predictions come from the Pace Engine rewritten in TypeScript, run in a Web Worker.

**Tech Stack:** React 18.3, react-router-dom 6, @supabase/supabase-js 2, Vite 8, TypeScript, Vitest + Testing Library
(jsdom). One small Swift change (Phase 3) and one migration (Phase 3).

**Spec:** `docs/superpowers/specs/2026-12-13-coach-web-app-design.md` (Part 1 general design, Part 2 each area; section
numbers below, such as §2.8, are Part 2's). Visual reference: canvas **Coach web app · 5 versions**, board V1
(https://claude.ai/artifact/UPHt6zJ7EbkGJzeaXrZh33). Every task's implementer reads the spec section it names.

**Status:** approved by the user, 13 Dec 2026, to be built task by task (superpowers:subagent-driven-development:
a fresh implementer per task and a reviewer before the next).

## Global Constraints

- Same words as the iPhone app wherever the spec quotes them; UK English ("metres", "colour").
- No colour, size or spacing literal in a component: tokens in `web/src/tokens.css`; numbers that code needs (the
  1,024 px breakpoint, thresholds) in `web/src/coach/tokens.ts`. No gradients.
- Every number the user reads uses `font-variant-numeric: tabular-nums` (the `.num` class from Task 0.5).
- Every workout or test time is typed in `DurationField` (Task 0.6): digits only, the colon added as you type.
- Controls at least 44 px tall; nothing hover-only; tap-then-tap for anything that can be dragged.
- Every write is a call to the database function the iPhone calls (`client.rpc(...)`), never a table insert or update.
  A database error message is shown as it comes, under the control that caused it.
- No Supabase URL, key or secret in code: `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` per Vite mode, as `/go` does.
  Staging builds never point at production.
- Port, don't re-invent: a ported rule file keeps the Swift function names in camelCase and copies every case of its
  Swift test file (`Rowing PalsTests/<Name>Tests.swift`) into `web/src/coach/rules/<name>.test.ts` with the same test
  names. A port whose test file has fewer cases than the Swift test file is unfinished.
- Sends the browser's IANA zone (`Intl.DateTimeFormat().resolvedOptions().timeZone`) as `p_time_zone` wherever the
  iPhone sends `TimeZone.current.identifier`.
- `/go` keeps working unchanged until Task 5.5, and `/coach` is not linked from `/go` until then (user, 2026-12-13).
- Each phase ends with its checklist in `docs/testing/` (click-by-click, as the user's other checklists) and goes up
  on rowingpals.com (staging data) when merged to `main`. New migrations go into `MIGRATIONS` in
  `scripts/build-production-sql.sh`.
- Run from `web/`: `npm test` (Vitest, `TZ=Europe/London`) and `npm run build` must both pass before every commit.

## Review Focus

1. **The week the clocks change** (25 Oct 2026 in London): a weekly 06:30 practice stays at 06:30 local on both sides
   of the change, and the month and week show 7 separate days. Tests `clockChangeWeekHasSevenDays` (Task 1.1) and
   `seriesSendsTimeZone` (Task 1.3).
2. **A club with more than 1,000 erg sessions in 90 days:** predictions use every session, not the first 1,000. Tests
   `fetchAllPagesReadsEveryPage` (Task 0.6) and `rosterLoadsPastOneThousandSessions` (Task 2.2).
3. **A rower with no showable prediction, a cox, or only private posts:** Compare and the crewing picker show "No
   erg posts", "Cox" or a blank, never `NaN`, `0:00` or a made-up Improved. Tests `improvedBlankWhenEitherEndMissing`
   (Task 3.5) and `candidateWithoutPredictionShowsNoTime` (Task 2.3).
4. **Two coaches saving at once** (both crew the same rower): the second save shows the database's "X is already in
   Y." under Save boat and keeps the coach's edits on screen. Test `saveBoatShowsServerErrorAndKeepsDraft` (Task 2.7).
5. **Closing the tab with unsaved changes** on an iPad: the browser's own leave warning appears in the practice
   editor, register, crewing and land session editor. Test `guardWarnsOnlyWhenDirty` (Task 0.6), used by each editor.

---

## Phase 0 · The frame

### Task 0.1: A second build entry at /coach

**Files:**
- Create: `web/coach/index.html`, `web/vite.coach.config.ts`, `web/src/coach/main.tsx`, `web/src/coach/CoachApp.tsx`,
  `web/src/coach/CoachApp.test.tsx`
- Modify: `web/package.json` (scripts), `web/netlify.toml`, `web/tsconfig*.json` if the new config needs including

**Interfaces:**
- Produces: `CoachApp(): JSX.Element` (a `BrowserRouter basename="/coach"`); `npm run build` builds `/go` then
  `/coach`; `npm run dev:coach` serves `/coach`.

- [ ] **Step 1: Write the failing test** `CoachApp.test.tsx` › `showsSignInWhenSignedOut`: render `<CoachApp />` with
  the Supabase client mocked to no session (mock as `App.test.tsx` does); expect the text "Sign in".
- [ ] **Step 2: Run** `npm test -- CoachApp` → FAIL (module not found).
- [ ] **Step 3: Implement.** `vite.coach.config.ts`: `root: "coach"`, `base: "/coach/"`, `envDir: ".."`,
  `build.outDir: "../dist/coach"`, `emptyOutDir: true`, `server.fs.allow: [".."]`, react plugin. `coach/index.html`
  is `/go`'s `index.html` with `<script type="module" src="../src/coach/main.tsx">`. `main.tsx` imports
  `../tokens.css` and renders `CoachApp`. Scripts: `"build": "tsc -b && vite build && vite build -c vite.coach.config.ts"`
  (the `--mode` that `build:site` passes must reach both builds: give the coach build the same `--mode`),
  `"dev:coach": "vite -c vite.coach.config.ts --mode staging"`. Netlify: add a redirect `/coach/*` → `/coach/index.html`
  status 200.
- [ ] **Step 4: Run** `npm test` → PASS; `npm run build` → `dist/go/index.html` and `dist/coach/index.html` both exist,
  and `grep -c '/coach/assets/' dist/coach/index.html` ≥ 1.
- [ ] **Step 5: Commit** "Coach web: second build entry at /coach".

### Task 0.2: Sign-in screens shared by /go and /coach

**Files:**
- Modify: `web/src/auth/authService.ts`, `web/src/auth/authService.test.ts`, `web/src/App.tsx` (route list moved out)
- Create: `web/src/auth/AuthRoutes.tsx`

**Interfaces:**
- Produces: `signInWithGoogle(client: SupabaseClient, returnTo: string = import.meta.env.BASE_URL): Promise<void>`
  (redirect is `${location.origin}${returnTo}`); `AuthRoutes(): JSX.Element[]`, the sign-in, create-account, verify and
  reset `<Route>`s, used by both `App` and `CoachApp`.

- [ ] **Step 1: Write the failing test** `authService.test.ts` › `googleReturnsToTheGivenPage`:
  `await signInWithGoogle(client, "/coach/")`; expect `signInWithOAuth` called with `options.redirectTo` equal to
  `` `${location.origin}/coach/` ``. Keep the existing `/go/` test passing with the default.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** the parameter; move the four auth routes into `AuthRoutes`; `CoachApp` renders them.
- [ ] **Step 4: Run** `npm test` → PASS (all `/go` tests still pass).
- [ ] **Step 5: Commit** "Web: sign-in screens shared with /coach; Google returns to the page it started on".

### Task 0.3: Who gets into the coach pages

**Files:**
- Create: `web/src/coach/gate/coachGate.ts`, `coachGate.test.ts`, `web/src/coach/gate/gateService.ts`,
  `web/src/coach/gate/NotCoachScreen.tsx`, `NotCoachScreen.test.tsx`
- Modify: `web/src/setup/setupService.ts` (`loadSetupState` also returns `clubRole`)

**Interfaces:**
- Produces:
  `type ClubRole = "member" | "admin" | "co_owner" | "owner"`;
  `type CoachStep = Step | "makeMeCoach" | "askOwner" | "ready"` (`Step` from `setup/nextStep.ts`);
  `coachGate(s: SetupState & { clubRole: ClubRole | null }): CoachStep`;
  `makeMeCoach(client): Promise<void>` (`set_club_coach` with `p_user` = own id, `p_on: true`).

- [ ] **Step 1: Write failing tests** `coachGate.test.ts`, one per row of §2.1:
  `signedOutGoesToSignIn`, `noUsernameGoesToUsername`, `noBirthDateGoesToBirthDate`, `noClubGoesToClub`,
  `requestedGoesToWaiting`, `coachIsReady` (isCoach, any role → "ready"), `ownerNotCoachMayMakeThemselvesCoach`
  (owner → "makeMeCoach"), `coOwnerNotCoachMayMakeThemselvesCoach`, `adminNotCoachAsksOwner` ("askOwner"),
  `memberNotCoachAsksOwner`. `NotCoachScreen.test.tsx` › `askOwnerShowsGoButton`: text "The coach pages are for your
  club's coaches." and "Ask your club's owner to make you a coach.", a link to `/go/`;
  › `makeMeCoachCallsRpc`: clicking **Make me a coach** calls `rpc("set_club_coach", { p_user: <own id>, p_on: true })`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.** `clubRole` is read from `profiles.club_role` in `loadSetupState` (one more column).
  `CoachApp` sends each step to the `/go` setup screen it already has (`UsernameScreen`, `BirthDateScreen`,
  `JoinClubScreen`, `WaitingScreen`) and "ready" to the shell (Task 0.5).
- [ ] **Step 4: Run** `npm test` → PASS.
- [ ] **Step 5: Commit** "Coach web: who gets in".

### Task 0.4: Create a club on the web

**Files:**
- Create: `web/src/coach/rules/clubNameRules.ts`, `clubNameRules.test.ts`, `web/src/coach/club/clubService.ts`,
  `clubService.test.ts`, `web/src/coach/club/CreateClubScreen.tsx`, `CreateClubScreen.test.tsx`
- Modify: `web/src/setup/JoinClubScreen.tsx` (a **Create a club** button, shown only under `/coach`)

**Interfaces:**
- Produces: `tidied(name: string): string`, `key(name: string): string`, `problem(name: string): string | null`,
  `takenMessage(name: string): string` (port of `Core/Services/ClubNameRules.swift`: 60 characters, trimmed, runs of
  spaces made one, compared ignoring capitals);
  `type JoinPolicy = "open" | "approval" | "invite"`;
  `createClub(client, c: { name: string; description: string; location: string; policy: JoinPolicy; focus: string }): Promise<string>`
  (`create_club`; parameter names from the Swift club service), `clubNameIsFree(client, name: string, except?: string): Promise<boolean>`.

- [ ] **Step 1: Write failing tests.** `clubNameRules.test.ts`: `tidiesSpaces` ("  River   side ") → "River side";
  `keyIgnoresCapitals`; `tooLong` (61 characters → the Swift message); `emptyHasProblem`. (No Swift test file exists:
  take the messages from the Swift source.) `CreateClubScreen.test.tsx` › `createsThenMakesCoach`: fill Club name, Who
  can join = approval, leave **I coach this club** ticked, Create → `create_club` called, then `set_club_coach` with own
  id; › `untickedDoesNotMakeCoach`; › `takenNameShowsMessage` (`club_name_is_free` → false shows `takenMessage`).
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** the screen with the fields and words of `Features/Clubs/ClubFormView.swift` (§2.1), in a
  `GroupedCard`, plus the ticked **I coach this club** row.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** "Coach web: create a club".

### Task 0.5: The shell: side bar, list beside detail, coach tokens

**Files:**
- Create: `web/src/coach/tokens.ts`, `web/src/coach/shell/CoachShell.tsx`, `CoachShell.test.tsx`,
  `web/src/coach/shell/SideBar.tsx`, `web/src/coach/shell/SplitView.tsx`, `SplitView.test.tsx`,
  `web/src/coach/shell/useWide.ts`, `web/src/coach/shell/Placeholder.tsx`
- Modify: `web/src/tokens.css` (coach tokens), `web/src/coach/CoachApp.tsx` (routes)

**Interfaces:**
- Produces: `WIDE_MIN_PX = 1024` (in `tokens.ts`); `useWide(): boolean` (matchMedia on `WIDE_MIN_PX`);
  `SplitView({ list, detail, onBack }: { list: ReactNode; detail: ReactNode | null; onBack: () => void })`;
  routes `/` (Needs you), `/calendar`, `/boats`, `/workouts`, `/rowers`, `/compare`, `/announcements`, `/notepad`,
  `/club`, `/profile`; each starts as `Placeholder` until its phase replaces it.
  CSS tokens: `--coach-sidebar-width: 232px`, `--coach-sidebar-icons-width: 72px`, `--coach-list-width: 380px`,
  `--coach-content-max: 1280px`, and the group colours `--group-senior-men: #f59e5b`, `--group-senior-women: #a6e06a`,
  `--group-novice-men: #4fc8d6`, `--group-novice-women: #f38bb8` (light values from the iPhone `Tokens.swift`); a `.num`
  class with `font-variant-numeric: tabular-nums`.

- [ ] **Step 1: Write failing tests.** `CoachShell.test.tsx` › `sideBarOrder`: the links read, in order, "Needs you",
  "Calendar", "Boats", "Workouts", "Rowers", "Compare", "Announcements", "Notepad", "Club", then the coach's name;
  › `narrowShowsIconsOnly` (with `useWide` false, names are visually hidden but still the links' accessible names).
  `SplitView.test.tsx` › `wideShowsBoth`; › `narrowShowsDetailOverListWithBack` (detail given → list hidden, a **Back**
  button calls `onBack`); › `narrowWithoutDetailShowsList`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** to the V1 board's look (side bar on `--surface-card`, hairline edge, active item in
  `--accent-brand`).
- [ ] **Step 4: Run** `npm test` and `npm run build` → PASS. Then `npm run dev:coach`, sign in as the staging coach in
  the browser pane, and screenshot the shell at 1440 × 900 and 820 × 1180; compare with the V1 board and note
  differences in the commit message.
- [ ] **Step 5: Commit** "Coach web: side bar and list-beside-detail frame".

### Task 0.6: Shared pieces: paging, unsaved changes, DurationField

**Files:**
- Create: `web/src/lib/fetchAllPages.ts`, `fetchAllPages.test.ts`, `web/src/coach/shared/useUnsavedGuard.ts`,
  `useUnsavedGuard.test.tsx`, `web/src/rules/durationEntry.ts`, `durationEntry.test.ts`,
  `web/src/components/DurationField.tsx`, `DurationField.test.tsx`

**Interfaces:**
- Produces:
  `fetchAllPages<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>, size = 1000): Promise<T[]>`;
  `useUnsavedGuard(dirty: boolean): void` (a `beforeunload` listener only while dirty, and React Router's `useBlocker`
  asking "Leave without saving?" in the page);
  port of `Core/Extensions/DurationEntry.swift` (same function names) in `durationEntry.ts`;
  `DurationField({ valueMs, onChange, allowsTenths }: { valueMs: number | null; onChange: (ms: number | null) => void; allowsTenths?: boolean })`.

- [ ] **Step 1: Write failing tests.** `fetchAllPagesReadsEveryPage`: a fake page source of 2,500 rows → returns 2,500
  and was called with (0, 999), (1000, 1999), (2000, 2999). `guardWarnsOnlyWhenDirty`: a dispatched `beforeunload`
  is prevented when dirty, not when clean. Every case of `Rowing PalsTests/DurationEntryTests.swift` copied into
  `durationEntry.test.ts`. `DurationField.test.tsx` › `typingDigitsAddsColon` ("701" shows "7:01", `onChange(421000)`);
  › `unreadableShowsRedAndRestoresOnBlur`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** "Web: paging past 1,000 rows, unsaved-changes guard, DurationField".

### Task 0.7: Phase 0 checklist and decision

**Files:**
- Create: `docs/testing/coach-web-phase0.md`
- Modify: `docs/design/v2-decisions.md` (decision 124: the coach web app, pointing at the spec), `CLAUDE.md` (Current
  focus: a short entry), `docs/production/web-launch.md` (add `https://rowingpals.com/coach/` and the local dev address
  to staging Supabase's Redirect URLs, click-by-click)

- [ ] **Step 1:** Write the checklist: sign in at rowingpals.com/coach with email, username and Google; a non-coach
  member sees the "Ask your club's owner" page; an owner who isn't a coach makes themselves one; a new account creates a
  club; the side bar on a laptop and an iPad held both ways. Say the Redirect URL step comes first.
- [ ] **Step 2: Commit** "Docs: coach web Phase 0 checklist, decision 124".

---

## Phase 1 · The week (§2.2–2.7, §2.14)

### Task 1.1: Calendar rules ported

**Files:**
- Create in `web/src/coach/rules/`: `calendarRules.ts`, `practiceFold.ts`, `rowerCalendarRules.ts`, `planRules.ts`,
  with a `.test.ts` each
- Reuse: `web/src/rules/calendar.ts` (`weekStart`, `weekRange`, `groupByLocalDay`) and `web/src/week/buildWeek.ts`:
  move anything already ported there into the new files and re-export it from the old place, so there is one copy.

**Interfaces:**
- Produces the Swift files' functions in camelCase, including `defaultEnd(start: Date): Date` (2 hours later),
  `earliestEnd`, `latestEnd`, `startingMark(...)` (`"present" | "late" | "absent" | "excused"`), `monthGrid(month: Date,
  startsOn: WeekStart): Date[][]`, the practice fold (decision 123), the rower calendar chips, and the plan helpers.
  Types `RegisterMark` and `PracticeKind` as in `Core/Models`.

- [ ] **Step 1: Write failing tests:** every case of `CalendarRulesTests`, `PracticeFoldTests`,
  `RowerCalendarRulesTests`, `PlanRulesTests`, plus `clockChangeWeekHasSevenDays` (the week of Mon 19 Oct 2026 in
  October's `monthGrid` → 7 distinct local dates, the last Sun 25 Oct).
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** "Coach web: calendar rules ported".

### Task 1.2: Who's available rules ported

**Files:** Create `web/src/coach/rules/rowerGroup.ts`, `availabilityRules.ts`, tests.

**Interfaces:** Produces `rowerGroupOf(p: { gender: string | null; category: string | null }): RowerGroup`
(`"seniorMen" | "seniorWomen" | "noviceMen" | "noviceWomen" | "notSet"`), `GROUP_NAMES` ("Senior men", "Senior women",
"Novice men", "Novice women", "Not set"), `weekGroups(...)`, `availableGroups(...)`.

- [ ] Steps 1–5 as Task 1.1, with every case of `RowerGroupTests` and `AvailabilityRulesTests`. Commit "Coach web:
  Who's available rules ported".

### Task 1.3: Calendar data

**Files:** Create `web/src/coach/calendar/calendarService.ts`, `calendarService.test.ts`, `calendarTypes.ts`.

**Interfaces:**
- Produces the read `loadMonth(client, clubId, month: Date): Promise<MonthData>` (practices with audiences and
  responses, events with responses, water sessions with boat counts, terms, `week_starts_on`) and the writes, each the
  RPC with the parameters `Core/Services/CalendarService.swift` sends:
  `createPractice(client, d: PracticeDraft): Promise<string>`, `updatePractice(client, id, restOfSeries: boolean, d)`,
  `cancelPractice(client, id, restOfSeries)`, `setPracticePlan(client, id, restOfSeries, kind, plan, rounds)`,
  `savePracticeWithPlan(client, id | null, restOfSeries, d, plan, rounds): Promise<string>` (throws
  `PlanNotSavedError` carrying the saved id when the second call fails), `setMarks(client, practiceId, marks)`,
  `saveTerm`, `deleteTerm`, `saveEvent`, `deleteEvent`, `setWeekStart`.

- [ ] **Step 1: Write failing tests** with a mocked client: `seriesSendsTimeZone` (`createPractice` with Every week
  sends `p_time_zone: "Europe/London"`); `planFailureKeepsPracticeId` (`set_practice_plan` errors → rejects with
  `PlanNotSavedError` whose `practiceId` is the created id); `setMarksSendsOnlyChanges`; `monthReadsArePaged` (uses
  `fetchAllPages`).
- [ ] **Step 2–4:** Run → FAIL, implement, run → PASS.
- [ ] **Step 5: Commit** "Coach web: calendar data".

### Task 1.4: Calendar page

**Files:** Create `web/src/coach/calendar/CalendarPage.tsx` (+ test), `MonthCard.tsx`, `DaySections.tsx`,
`PracticeCard.tsx`, `AddMenu.tsx`.

**Interfaces:** Consumes Tasks 1.1–1.3. Produces routes `/calendar` and `/calendar/:day`.

- [ ] **Step 1: Write failing tests** (`CalendarPage.test.tsx`, fake `MonthData`): `chosenWeekOpensIntoChips` (a chip
  shows the time and a green tick with "3"); `cancelledPracticeHasNoChip`; `practiceCardShowsCounts` ("3 available · 1
  can't · 2 no answer"); `landSessionShowsInsidePractice` (one card, not two); `takeRegisterOnlyTodayOrEarlier`;
  `addMenuListsSevenKinds` (Practice, Weights session, Mixed session, Land session, Water session, Race or regatta,
  Other event).
- [ ] **Step 2–4.** Then screenshot at 1440 wide and compare with the iPhone month (decision 122) and V1's look.
- [ ] **Step 5: Commit** "Coach web: Calendar".

### Task 1.5: Practice, weights and mixed editors

**Files:** Create `web/src/coach/calendar/PracticeEditor.tsx` (+ test), `PlanEditor.tsx` (+ test), `SeriesChoice.tsx`.

- [ ] **Step 1: Write failing tests:** `newPracticeDefaults` (06:30–08:30, Every week on, Until 8 weeks later);
  `startsMovesEnds` (Starts 07:00 → Ends 09:00); `editingSeriesAsksWhich` ("This practice only" / "This and the rest of
  the series"); `planReorderWithButtons` (↓ on item 1 swaps items 1 and 2); `roundsLimited` (1–20, mixed only);
  `planNotSavedShowsRetry` (shows "The practice is saved but its plan isn't. Try again." and **Retry** calls only
  `setPracticePlan`); `editorGuardsUnsaved` (uses `useUnsavedGuard`).
- [ ] **Step 2–4.** **Step 5: Commit** "Coach web: practice, weights and mixed editors".

### Task 1.6: Who's available

**Files:** Create `web/src/coach/calendar/WhosAvailablePage.tsx` (+ test), `GroupCard.tsx`.

- [ ] **Step 1: Write failing tests:** `fourGroupsWithTicks`; `notInvitedCellIsEmpty`; `pickedPracticeListsOnlyAvailable`
  (no "Can't" or "No answer" lists, decision 123); `coxPill`; `planBoatsLinkOpensWaterSession` (a link to
  `/boats/new?practice=<id>`, built in Task 2.6); `weekFitsWithoutSideScroll` (at 1440 the grid has no sideways
  scrolling).
- [ ] **Step 2–4.** **Step 5: Commit** "Coach web: Who's available".

### Task 1.7: The register

**Files:** Create `web/src/coach/calendar/RegisterPage.tsx` (+ test), `RegisterRow.tsx`.

- [ ] **Step 1: Write failing tests:** `fourMarks` (Present, Late, Absent, Excused buttons per row); `startingMarks`
  (from `startingMark`); `suggestedChip` ("Suggested" when they posted that day); `countsUpdate`; `saveSendsChanges`;
  `lastChangeLine` ("Sam changed Absent → Present at 07:12"); `twoColumnsInLandscape` (wide → two columns);
  `saveBarFixed`; `registerGuardsUnsaved`.
- [ ] **Step 2–4.** Screenshot at 1180 × 820 (an iPad held sideways). **Step 5: Commit** "Coach web: register".

### Task 1.8: Attendance totals and Club → Season

**Files:** Create `web/src/coach/calendar/AttendancePage.tsx` (+ test), `web/src/coach/club/SeasonSection.tsx` (+ test),
`web/src/coach/club/ClubPage.tsx` (only Season for now).

- [ ] **Step 1: Write failing tests:** attendance — `periodsThisTermFourWeeksCustom`; `bySquadAndByRowerSideBySide`
  (wide); `lowestFirstOrder` (the totals' own cases are already in Task 1.1). Season — `addTermCallsSaveTerm`;
  `weekStartsOnCallsSetWeekStart`.
- [ ] **Step 2–4.** **Step 5: Commit** "Coach web: attendance totals and season".

### Task 1.9: Races and events

**Files:** Create `web/src/coach/calendar/EventEditor.tsx` (+ test), `EventPage.tsx` (+ test).

- [ ] **Step 1: Write failing tests:** `multiDayShowsLastDay`; `squadsOrWholeClub`; `eventPageLists` (Can race / Can't
  race / No answer yet); `crewBoatsLinkCarriesEvent` (`/boats/new?event=<id>`); `deleteAsksFirst`.
- [ ] **Step 2–4.** **Step 5: Commit** "Coach web: races and events".

### Task 1.10: Share week picture

**Files:** Create `web/src/coach/rules/shareCardRules.ts` (+ test), `web/src/coach/share/ShareWeekCard.tsx` (SVG),
`web/src/coach/share/sharePicture.ts` (+ test), `ShareWeekDialog.tsx` (+ test).

**Interfaces:** Produces `svgToPng(svg: SVGSVGElement, scale: number): Promise<Blob>`;
`sharePicture(blob: Blob, text: string, how: "share" | "copy" | "download"): Promise<void>` (**Share** with Web Share
and files, offered only when `navigator.canShare({ files })`; **Copy picture** with a clipboard `ClipboardItem`;
**Download picture** named `rowing-pals-week-<yyyy-mm-dd>.png`). Reused by Task 4.3.

- [ ] **Step 1: Write failing tests:** every case of `ShareCardRulesTests`; `footerText` ("Attendance can be done at
  rowingpals.com/go"); `noNamesOnCard`; `tabletShares` (canShare true → **Share** shown and `navigator.share` called with
  one file); `laptopDownloadsAndCopies` (canShare false → **Download picture** and **Copy picture** only).
- [ ] **Step 2–4.** Open the PNG and compare it side by side with the iPhone's share picture. **Step 5: Commit**
  "Coach web: Share week".

### Task 1.11: Needs you, the week's lines

**Files:** Create `web/src/coach/needs/needsYouRules.ts` (+ test), `needsYouService.ts`, `NeedsYouPage.tsx` (+ test),
`dismissals.ts` (+ test), `remind.ts` (+ test).

**Interfaces:**
- Produces `type NeedLine = { kind: "notAnswered" | "comingLess" | "notFaster" | "noErgPosts" | "boatUnfinished" |
  "notCrewed"; rowerId?: string; sessionId?: string; text: string; fix: "remind" | "openRower" | "seePieces" |
  "addTestScore" | "crewBoat" }`;
  `NEEDS = { attendanceBelow: 0.7, minPractices: 4, fasterBy: -0.3, weeks: 4, boatDays: 7 }` in `tokens.ts`;
  `weekLines(data: NeedsWeekData, today: Date): NeedLine[]`; `totals(...)`; later phases add `boatLines` (Task 2.8)
  and `progressLines` (Task 3.8) to the same list.
  `dismissedToday(key: string, today: Date): boolean`, `dismiss(key, today)`, `undo(key)` (localStorage, keyed by
  local day); `remindLink(firstName: string): string` (`https://wa.me/?text=` + encoded "Hi Ben, can you say which
  practices you can make next week? rowingpals.com/go").

- [ ] **Step 1: Write failing tests:** `notAnsweredOnlyIfInAudience`; `comingLessUnderSeventyPercent` (2 of 4 = 50% →
  line; 3 of 4 = 75% → none); `comingLessNeedsFourPractices`; `excusedLeftOut`; `lateCountsAsAttended`;
  `dismissedComesBackTomorrow`; `remindTextEncoded`; page — `totalsFilter` (tapping "Answered next week" shows only
  not-answered lines), `doneTodayUndo`, `nextWeekAmberUnderHalf`, `remindAllNamesEveryone`.
- [ ] **Step 2–4.** Screenshot at 1440 and compare with the V1 board. **Step 5: Commit** "Coach web: Needs you".

### Task 1.12: Phase 1 checklist

- [ ] Write `docs/testing/coach-web-phase1.md` (Calendar, editors, Who's available, the register on an iPad,
  attendance, season, events, Share week on a laptop and an iPad, Needs you with Remind), each change checked on the
  iPhone too (the rower sees the practice, the alert arrives). Commit "Docs: coach web Phase 1 checklist".

---

## Phase 2 · Boats and crewing, with the Pace Engine (§2.8)

### Task 2.1: The Pace Engine in TypeScript

**Files:** Create `web/src/paceEngine/` with one `.ts` per Swift file in `Packages/PaceEngine/Sources/PaceEngine/`
(same names, camelCase), `index.ts`, and `goldenVectors.test.ts`.

**Interfaces:** Produces `predict(history: SessionInput[], targetDistance: number, asOf: Date, config?: EngineConfig,
athlete?: AthleteProfile | null): Prediction` and its types, with field names as in `Prediction.swift`;
`schemaVersion = "anchor-impulse/1.7"`. Days are counted on the local calendar, as `CalendarDays` does.

- [ ] **Step 1: Write the failing test** `goldenVectors.test.ts`: import `../../../PaceEngine/golden_vectors.json`;
  expect `schema_version === schemaVersion` and 66 cases; for each case, `it(case.name)` compares every field
  `GoldenVectorTests.swift` compares (numbers within `tolerance.seconds`, 0.02; formatted strings, confidence and counts
  exactly); and one `it` per `parsing` group.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** file by file, following the Swift (and `PaceEngine/SPEC.md`).
- [ ] **Step 4: Run** → all 66 cases and every parsing check PASS.
- [ ] **Step 5: Commit** "Web: Pace Engine 1.7 in TypeScript, matching the golden vectors".

### Task 2.2: Squad predictions in a worker

**Files:** Create `web/src/coach/predictions/predictionHistory.ts` (+ test), `rosterData.ts` (+ test),
`predictionWorker.ts`, `usePredictions.ts`.

**Interfaces:**
- Produces `historyFrom(rows: SessionRow[], declaredBests: DeclaredBest[]): SessionInput[]` (port of
  `PredictionService.history` and its declared-best rows); `isShowable(p: Prediction): boolean`;
  `loadRosterData(client, clubId, asOf: Date, daysBefore = 90): Promise<RosterData>` (the reads of
  `CoachingService.load`, sessions paged with `fetchAllPages`, columns exactly `PredictionService.sessionColumns`);
  `usePredictions(data: RosterData | null, asOfs: Date[]): Map<string, Map<string, Prediction | null>>` (rower → ISO
  day → prediction, worked out in `predictionWorker.ts`).

- [ ] **Step 1: Write failing tests:** `historyMatchesSwift` (the history-building cases in `CoachingSnapshotTests`
  and `CoachingRulesTests`); `rosterLoadsPastOneThousandSessions` (1,500 fake rows → 1,500 in `RosterData`);
  `populationEstimateNotShowable`; `asOfEarlierUsesOnlyEarlierSessions`.
- [ ] **Step 2–4.** **Step 5: Commit** "Coach web: squad predictions".

### Task 2.3: Boat rules ported

**Files:** Create `web/src/coach/rules/boatType.ts`, `boatRules.ts`, `crewRules.ts`, `crewPicker.ts`, tests.

**Interfaces:** Produces the Swift functions of `BoatRules`, `BoatType` and `CrewRules`, and from `CrewBoatViewModel`:
`candidates(...)` (order: not in this boat, unblocked, Fits, name), `pickerTitle(...)`, `unansweredNote(n)`,
`choose`, `swap`, `empty`, `changeType` (drops seats that no longer exist), `changeRigging`.

- [ ] **Step 1: Write failing tests:** every case of `BoatRulesTests` and `CrewRulesTests`;
  `candidateWithoutPredictionShowsNoTime` (the line reads "Novice · Stroke side", no "2k pred."); `chooseMovesToNextEmpty`;
  `changeTypeDropsSeats`.
- [ ] **Step 2–4.** **Step 5: Commit** "Coach web: boat rules ported".

### Task 2.4: The race-graphic boat as SVG

**Files:** Create in `web/src/coach/boats/drawing/`: `raceBoatGeometry.ts` (+ test), `boatPalette.ts` (+ test),
`RaceBoat.tsx`, `SidewaysBoatStrip.tsx`; the `Tokens.Boat.Race` values go into `tokens.ts`.

**Interfaces:** Produces `RaceBoat({ boat, pointsPerMetre, highlightSeat?, selectedSeat?, onSeatTap? })` and
`SidewaysBoatStrip({ children, centreOn? })`; `normalisedColour(input: string): string | null` (upper-case `#RRGGBB`).

- [ ] **Step 1: Write failing tests:** geometry numbers for 1x, 4+ and 8+ at 22 and 34 pt/m equal the Swift's (work
  them out from `RaceBoatGeometry.swift` and write them into the test); `colourUppercased` ("#a1b2c3" → "#A1B2C3");
  `badColourNull`.
- [ ] **Step 2–4.** Draw all eight boat types on a scratch page; screenshot and compare with the iPhone's Boats tab.
- [ ] **Step 5: Commit** "Coach web: race-graphic boats".

### Task 2.5: Boat data

**Files:** Create `web/src/coach/boats/boatService.ts` (+ test).

**Interfaces:** Produces the reads of `BoatService.swift` and `saveWaterSession`, `deleteWaterSession`,
`saveSessionBoat`, `addSavedBoat`, `deleteSessionBoat`, `saveSavedBoat`, `deleteSavedBoat`,
`sendWaterSession(): Promise<number>`, each with the iPhone's parameters; `saveWaterSession` reads the session again
afterwards (the database may have linked a practice).

- [ ] **Step 1: Write failing tests:** `colourSentUppercase`; `seatsAsJson` (`[{seat:1,user:"…"}]`);
  `serverErrorPassedThrough` ("Ben is already in M1 four." reaches the caller unchanged); `saveReadsAgain`.
- [ ] **Step 2–4.** **Step 5: Commit** "Coach web: boat data".

### Task 2.6: Boats page and water session

**Files:** Create `web/src/coach/boats/BoatsPage.tsx` (+ test), `WaterSessionPage.tsx` (+ test), `AddBoatDialog.tsx`
(+ test), `BoatTile.tsx`. Routes `/boats`, `/boats/session/:id`, `/boats/new` (query `practice`, `event` or `with`),
`/boats/saved/:id`.

- [ ] **Step 1: Write failing tests:** `sessionsAndSavedSwitch`; `todayHeaderCounts` ("2 boats · 9 rowers");
  `notInBoatYetNextSessionOnly`; `deleteTileAsksFirst`; `newFromPracticeCopiesTimes`; `newFromRaceStartsAtEight`;
  `autosavesWhenAddingBoat`; `autosavesOnLeaveWithTitle`; `noTitleMessage` ("Give the session a title first.");
  `sendButtonText` ("Send to 9 rowers" / "All boats sent"); `addBoatHidesSavedAlreadyIn`.
- [ ] **Step 2–4.** **Step 5: Commit** "Coach web: Boats and water sessions".

### Task 2.7: Crew a boat

**Files:** Create `web/src/coach/boats/CrewBoatPage.tsx` (+ test), `SeatButtons.tsx`, `CrewPicker.tsx`,
`useSeatDrag.ts` (+ test), `ColourPicker.tsx`.

- [ ] **Step 1: Write failing tests:** `pickerAlwaysOpenOnWide`; `tapSeatThenRower`; `onlyAvailableOffered` with the
  footnote "Only rowers who said they can make it are offered. 3 haven't answered yet."; `dragSwapsSeats` (pointer
  down, a 250 ms hold, move onto seat 3, up → swapped); `tapAloneDoesNotDrag`; `anyColourUsesColourInput`;
  `keepInSavedBoatsDefault`; `saveBoatShowsServerErrorAndKeepsDraft`; `noAutosaveOnLeave` (leaving with changes asks);
  `crewWithTheseFromCompare` (`?with=id1,id2` puts them first in the picker).
- [ ] **Step 2–4.** Screenshot an eight at 1440 and at iPad width; compare with the iPhone's crewing screen.
- [ ] **Step 5: Commit** "Coach web: crew a boat".

### Task 2.8: Boats in Needs you and the Calendar; checklist

**Files:** Modify `needsYouRules.ts` (+ test), `PracticeCard.tsx` (+ test); create `docs/testing/coach-web-phase2.md`.

- [ ] **Step 1: Write failing tests:** `boatLinesNextSevenDays` (empty seat → "boatUnfinished", not sent → the same,
  no boats → "notCrewed", day 8 → none); `practiceCardBoatsLine` ("2 boats crewed · 9 rowers · sent").
- [ ] **Step 2–4.** **Step 5:** Write the checklist (crew on a laptop, swap by dragging on an iPad, send, the rower's
  phone gets "Your boat" and sees it on the Feed, the 2k under each seat equals the coach's iPhone). Commit "Coach web:
  boats in Needs you; Phase 2 checklist".

---

## Phase 3 · Rowers, Compare and Add a test score (§2.11, §2.12, §2.17)

### Task 3.1: The database function for a coach's test score

**Files:** Create `docs/migrations/2026-12-14-coach-entered-bests.sql`; modify `docs/schema.sql`,
`scripts/build-production-sql.sh` (`MIGRATIONS`).

**Interfaces:** Produces the column `declared_bests.entered_by uuid null references profiles(id) on delete set null`
and `coach_set_declared_best(p_user uuid, p_distance_m int, p_duration_ms int, p_on date) returns void`, security
definer, `set search_path = public`; it raises "You can only add scores for rowers you coach." unless
`coaches_rower(p_user)`, and upserts the row on `declared_bests`' own key with `entered_by = auth.uid()`;
`revoke all … from public, anon`, `grant execute … to authenticated`. The existing triggers put it on the boards
marked ENTERED.

- [ ] **Step 1:** Write the migration (matching the columns and unique key in
  `docs/migrations/2026-10-15-declared-bests.sql` and `2026-12-11-entered-bests.sql`), add it to `schema.sql` and
  `MIGRATIONS`; run `scripts/build-production-sql.sh` → it finishes without error.
- [ ] **Step 2:** In `docs/testing/coach-web-phase3.md` section 1, give the user click-by-click steps to run it in
  staging's SQL editor, and a SQL check that asks for the ids first.
- [ ] **Step 3: Commit** "Migration: coaches can enter a rower's test score".

### Task 3.2: "Entered by your coach" on the iPhone

**Files:** Modify the Your bests model and row in `Rowing Pals/` (find them with
`grep -rn "declared_bests" "Rowing Pals"`); test in `Rowing PalsTests/`.

- [ ] **Step 1: Write the failing Swift test** `enteredByCoachShowsLine`: a decoded declared best with `entered_by` set
  gives the row note "Entered by your coach"; without it, none.
- [ ] **Step 2–4:** Run it in the simulator (XcodeBuildMCP `test_sim`) → FAIL, implement, → PASS; build, and screenshot
  Your bests.
- [ ] **Step 5: Commit** "Your bests: entered by your coach".

### Task 3.3: Rowers data and rules

**Files:** Create `web/src/coach/rules/coachingRules.ts` (+ test), `web/src/coach/rowers/rowersService.ts` (+ test),
`makeRower.ts` (+ test).

**Interfaces:** Produces the `CoachingRules` functions (orders Behind target, On target, Best to worst, Worst to best,
Attendance, Not logged, Name; flags No recent session, Elevated effort, Likely mistagged);
`makeRower(data: RosterData, predictions, rowerId): RowerCard`; `athleteDetails(client, ids)` (`coach_athlete_details`);
`photoUrls(client, paths)` (signed URLs, as the iPhone makes them).

- [ ] **Step 1: Write failing tests:** every case of `CoachingRulesTests`; `bodyweightHiddenForJuniors` (the RPC's null
  is shown as hidden); `noVisibilityOverride` (the sessions query adds no filter or column that would reach private
  posts: database rules decide).
- [ ] **Step 2–4.** **Step 5: Commit** "Coach web: rowers data".

### Task 3.4: Rowers page and a rower's page

**Files:** Create `web/src/coach/rowers/RowersPage.tsx` (+ test), `RowerPage.tsx` (+ test), `RowerRow.tsx`.

- [ ] **Step 1: Write failing tests:** `orderMenuSevenOrders`; `rowShowsWeekAndPredicted` ("7:01 ± 4"); `flagsShown`;
  `rowerPageSections` (this week, 8 weeks, zone mix, effort, tests with W/kg, predicted 2k, this term's marks, photos);
  `compareLink` (`/compare?with=<id>`).
- [ ] **Step 2–4.** Screenshot. **Step 5: Commit** "Coach web: Rowers".

### Task 3.5: Compare rules

**Files:** Create `web/src/coach/compare/compareRules.ts` (+ test).

**Interfaces:** Produces `type Period = { from: Date; to: Date }`;
`improved(start: Prediction | null, end: Prediction | null): number | null` (end split − start split, s/500m, null
unless both are showable); `improvedTone(v: number | null): "faster" | "notFaster" | "none"` (≤ −0.3 is faster);
`attendanceIn(period, marks)`, `volumeIn(period, dailyTotals)`, `lastSetWorkout(period, results)`;
`quadrant(attendance: number, improved: number): "comingFaster" | "fasterMissing" | "comingNotFaster" | "push"`, named
"Coming and getting faster", "Getting faster, missing practice", "Coming but not getting faster", "Push: missing and
not faster" (attendance split at `NEEDS.attendanceBelow`, Improved at `NEEDS.fasterBy`);
`improvedBreakdown(history, period): { label: string; change: number }[]` (best early against best late, per distance
or time rowed in both).

- [ ] **Step 1: Write failing tests:** `improvedBlankWhenEitherEndMissing`; `improvedNegativeIsFaster` (start 105.0, end
  104.2 → −0.8, "faster"); `quadrantNames`; `breakdownPairsSameDistance` ("2k −3.0 s"; a 5k rowed only early is left
  out); `coxRowsSayCox`.
- [ ] **Step 2–4.** **Step 5: Commit** "Coach web: Compare rules".

### Task 3.6: Compare page

**Files:** Create `web/src/coach/compare/ComparePage.tsx` (+ test), `SquadTable.tsx`, `CompareChart.tsx`,
`OverTimeChart.tsx`, `PiecesView.tsx`.

**Interfaces:** Consumes `usePredictions` with `asOfs` = the period's start, its end, and each week between (Over time).

- [ ] **Step 1: Write failing tests:** `periodChoices` (4 weeks · This term · Your dates); `everyColumnSorts`;
  `noErgPostsOffersTestScore`; `tickActions` (Crew a boat with these → `/boats/new?with=…`, Message them → wa.me);
  `chartDotPerRowerInGroupColour`; `tapDotTicks`; `quadrantLabelsOnlyForAttendanceByFaster`; `overTimeNamesLineEnds`
  (no colour-only legend); `improvedOpensBreakdown` (tapping a rower's Improved shows `improvedBreakdown`);
  `loadingDoesNotBlock` (the table shows before predictions arrive, those cells read "…").
- [ ] **Step 2–4.** Screenshot at 1440; compare with the V3 board's table and chart. **Step 5: Commit** "Coach web:
  Compare".

### Task 3.7: Add a test score

**Files:** Create `web/src/coach/rowers/AddTestScoreDialog.tsx` (+ test); add `coachSetDeclaredBest` to
`rowersService.ts`.

- [ ] **Step 1: Write failing tests:** `testChoices` (2k, 5k, 6k, 30′ and the club's tests); `timeTypedInDurationField`;
  `savesWithRpc` (`coach_set_declared_best` with distance, duration in ms, date); `errorShownUnderSave`;
  `predictionRefreshesAfterSave`.
- [ ] **Step 2–4.** **Step 5: Commit** "Coach web: Add a test score".

### Task 3.8: Progress in Needs you; checklist

**Files:** Modify `needsYouRules.ts` (+ test); finish `docs/testing/coach-web-phase3.md`.

- [ ] **Step 1: Write failing tests:** `notFasterLine` ("No faster in 4 weeks (+0.4 s/500m)", fix seePieces);
  `noErgPostsLine` (no erg session in 90 days and no declared best); `coxNeverListed`; `gettingFasterTotal`.
- [ ] **Step 2–4.** **Step 5:** the checklist (Compare against the coach's iPhone numbers for three rowers; enter a
  score and see ENTERED on the test board and "Entered by your coach" on the rower's iPhone). Commit.

---

## Phase 4 · Workouts, results and the notepad (§2.9, §2.10)

### Task 4.1: Workout rules and data

**Files:** Create `web/src/coach/rules/workoutRules.ts` (+ test), `web/src/coach/workouts/workoutService.ts` (+ test).

**Interfaces:** Produces the `WorkoutRules` functions (`section`: Today / Upcoming / Past), `statuses(...)` (port of
`WorkoutService.statuses`), `autoTitle(pieces)` (from `NewWorkoutViewModel`), and `createWorkout`, `updateWorkout`,
`deleteWorkout` with the iPhone's parameters. "Auto" split = each rower's own, from the engine.

- [ ] Steps 1–5 with every case of `WorkoutRulesTests`, plus `editDoesNotAlertAgain` (an update sends what the iPhone
  sends so rowers aren't alerted again). Commit "Coach web: workout rules and data".

### Task 4.2: Workouts page and land session editor

**Files:** Create `web/src/coach/workouts/WorkoutsPage.tsx` (+ test), `LandSessionEditor.tsx` (+ test),
`PieceEditor.tsx` (+ test).

- [ ] **Step 1: Write failing tests:** `threeSections`; `titleWrittenFromPieces` until one is typed;
  `zoneHiddenOnTestDay`; `forWholeClubSquadsRowers` ("12 rowers get …"); `rateRangeTenToSeventy`; `splitAutoOrTyped`
  (DurationField); `editorGuardsUnsaved`.
- [ ] **Step 2–4.** **Step 5: Commit** "Coach web: workouts".

### Task 4.3: Results and Share workout

**Files:** Create `web/src/coach/workouts/ResultsPage.tsx` (+ test), `ShareWorkoutCard.tsx`.

- [ ] **Step 1: Write failing tests:** `filtersAllDoneNotYet`; `absentAfterTheDay`; `everyRepInOneRow` (wide);
  `cellAgainstTarget`; `shareUsesSharePicture` (Task 1.10's `sharePicture`).
- [ ] **Step 2–4.** **Step 5: Commit** "Coach web: results and Share workout".

### Task 4.4: Notepad and notebook

**Files:** Create `web/src/coach/rules/notepadRules.ts`, `notebookRules.ts` (+ tests),
`web/src/coach/notepad/notepadService.ts` (+ test), `NotepadPage.tsx` (+ test), `NotebookPage.tsx` (+ test).

- [ ] **Step 1: Write failing tests:** every case of `NotepadRulesTests` (leaving out the scanning join) and
  `NotebookRulesTests`; `rowerPostShowsDot`; `typedScoreKinds` (split, time or metres, rate, Sat out, Next);
  `noScanButton`; `scannedOnIphoneShows`; `summaryOrEveryPiece`; `notebookBySquadSplitsAgainstTarget`.
- [ ] **Step 2–4.** **Step 5:** commit, and write `docs/testing/coach-web-phase4.md` (set a workout on the web, rowers
  see it on the iPhone, results fill in, a notepad typed on the web and scanned on the iPhone shows on both). Commit.

---

## Phase 5 · Announcements, the club, and opening it (§2.13, §2.15, §2.16)

### Task 5.1: Announcements

**Files:** Create `web/src/coach/rules/announcementRules.ts` (+ test), and in `web/src/coach/announcements/`:
`announcementService.ts` (+ test), `AnnouncementsPage.tsx` (+ test), `AnnouncementEditor.tsx` (+ test).

- [ ] **Step 1: Write failing tests:** every case of `AnnouncementRulesTests`; `headingLimit` ("Keep the heading to 80
  characters."); `durations` (24 hours, 3 days, 1 week, Until…); `listsLiveAndLastTwoWeeks`; `deleteAsks` ("It comes
  off every rower's Feed straight away.").
- [ ] **Step 2–4.** **Step 5: Commit** "Coach web: announcements".

### Task 5.2: Members and squads

**Files:** Create `web/src/coach/rules/clubRole.ts` (+ test), `web/src/coach/club/MembersSection.tsx` (+ test),
`MemberDialog.tsx` (+ test), `SquadsSection.tsx` (+ test), `InviteRowerDialog.tsx`; extend `clubService.ts`.

- [ ] **Step 1: Write failing tests:** every case of `ClubRoleTests`; `actionsFollowRole` (an admin sees Accept/Decline
  and Remove for members but not Make coach; a co-owner sees Make coach); `newCodeWarns` ("The old code will stop
  working."); `ownerHandsOver`; `squadSelectAll`; `deleteSquadKeepsRowers` (its words).
- [ ] **Step 2–4.** **Step 5: Commit** "Coach web: members and squads".

### Task 5.3: Club details, verification, challenges, club tests

**Files:** Create `web/src/coach/rules/challengeRules.ts` (+ test), `web/src/coach/club/ClubDetailsSection.tsx`,
`ChallengesSection.tsx`, `ClubTestsSection.tsx` (+ tests).

- [ ] **Step 1: Write failing tests:** every case of `ChallengeRulesTests`; `twoSquadsAtLeast`; `yearLimit`;
  `clubTestsOnlyAdmins` (a coach who is a plain member sees no **Add a club test**); `verificationOwnerOnly`.
- [ ] **Step 2–4.** **Step 5: Commit** "Coach web: club details, challenges, club tests".

### Task 5.4: Profile and settings

**Files:** Create `web/src/coach/profile/ProfilePage.tsx` (+ test).

- [ ] **Step 1: Write failing tests:** `editNameAndPhoto`; `helperTextToggle` (decision 98, the same stored setting
  as the iPhone); `signOut`; `deleteAccountUsesFunction` (the same `delete-account` call `/go` makes).
- [ ] **Step 2–4.** **Step 5: Commit** "Coach web: profile and settings".

### Task 5.5: Open it: the link from /go, docs, last checklist

**Files:** Modify `web/src/week/WeekScreen.tsx` (+ test), `CLAUDE.md`, `docs/design/v2-decisions.md`,
`docs/production/web-launch.md`, `docs/production/app-store-launch.md` (production Redirect URL for `/coach/`); create
`docs/testing/coach-web-phase5.md`.

- [ ] **Step 1: Write the failing test** `WeekScreen.test.tsx` › `coachSeesCoachToolsLink`: a coach sees **Coach tools**
  linking to `/coach/`, and no longer "Coach tools are in the iPhone app for now."
- [ ] **Step 2–4.** **Step 5:** the checklist (a whole week run from a laptop and an iPad with no iPhone: create the
  club, invite, squads, practices, register, boats, workouts, Compare, announcements) and the docs. Commit "Coach web:
  open from /go; Phase 5 checklist".
