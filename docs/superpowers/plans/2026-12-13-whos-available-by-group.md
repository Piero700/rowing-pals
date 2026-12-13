# Who's available by group, and boats inside the practice — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The coach's Who's available shows the whole week split into senior men, senior women, novice men and novice women (each group opens and closes), lists only rowers who can come under the picked practice with a COX pill, and boats planned for a practice show inside that practice everywhere instead of as a second calendar item.

**Architecture:** Pure rules first (`RowerGroup`, `AvailabilityRules`, `PracticeFold`), each unit-tested, then thin SwiftUI views that read them. "Boats inside the practice" is a read-side fold (design approach A): a `water_sessions` row with a `practice_id` of an open practice is drawn inside that practice by every reader; nothing in the database changes.

**Tech Stack:** SwiftUI (iOS, `@Observable`), Swift Testing (`import Testing`), Supabase Swift client; web: React + Vite + TypeScript, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-13-whos-available-by-group-design.md` (decision 123). Visual reference: canvas board V1, https://claude.ai/artifact/PkW8tXkG6z7bDm5xQK4biU, page "Who's available · 3 versions".

## Global Constraints

- Tokens only: no colour, font size or spacing literal in a view (CLAUDE.md). New colours go in `DesignSystem/Tokens.swift`.
- Every numeral `.monospacedDigit()` / `.tabularNumerals()`.
- UK English copy. Group names exactly: "Senior men", "Senior women", "Novice men", "Novice women", "Not set".
- Group colours (dark / light): senior men `#F59E5B` / `#A85413`, senior women `#A6E06A` / `#4D7A12`, novice men `#4FC8D6` / `#0E7C88`, novice women `#F38BB8` / `#B0306A`. Used for nothing else.
- Ticks: ✓ `Tokens.Accent.success`, ✗ `Tokens.Ink.secondary`, – `Tokens.Surface.line`, not invited: empty cell.
- Footnote copy exactly: "Only available rowers are offered when you crew the boats. The boats are saved into this practice, so nothing new is added to the calendar." (keeps `.guidance()`).
- Share picture copy: "Boats planned", with " · meet HH:MM" when the session has a meet time. Rower/web copy: the existing seat text ("You’re at stroke in M1 four") or "Boats planned".
- Build screens from small `View` structs (`ScreenStackDepthTests` must still pass). One type per file. No force unwraps.
- No migration. Don't touch `save_water_session`, `send_water_session`, push text, the Feed boat card or race boats.
- Wide (Duo): same content, `.readableColumn()`; nothing added (decision 118).

## Review Focus

1. A rower invited to some practices but not others: the cells for the others must be empty, and "Can come" must count only invited rowers (Task 2 test `notInvitedCellIsEmpty`).
2. A rower with no gender (or an old profile without the column): lands in "Not set", never crashes or disappears (Task 1 `missingGenderIsNotSet`, `decodesWithoutGenderAndCategory`).
3. A practice cancelled after boats were planned: its water session must still show on its own on every calendar, never vanish (Task 4 `cancelledPracticeLeavesWaterStandalone`).
4. A week with no practices: no group cards, the screen's existing empty text stays (Task 2 `noPracticesNoGroups`).
5. A rower who answered and was later removed from the practice's audience: not shown and not counted (Task 2 `answerOutsideAudienceIgnored`).

---

### Task 1: Rower groups, member gender/category, group colour tokens

**Files:**
- Create: `Rowing Pals/Core/Models/RowerGroup.swift`
- Modify: `Rowing Pals/Core/Models/ClubMember.swift`, `Rowing Pals/Core/Services/CalendarService.swift` (`members()`), `Rowing Pals/DesignSystem/Tokens.swift`
- Test: `Rowing PalsTests/RowerGroupTests.swift`

**Interfaces:**
- Produces:
  - `enum RowerGroup: Int, CaseIterable, Identifiable, Hashable { case seniorMen, seniorWomen, noviceMen, noviceWomen, notSet }` (raw value = display order), `var label: String`, `var id: Int`, `static func of(gender: RowerGender?, category: RowerCategory?) -> RowerGroup` (no gender → `.notSet`; no category → novice, matching the column default).
  - `ClubMember` gains `let gender: RowerGender?`, `let category: RowerCategory?`, `var group: RowerGroup`; the memberwise `init` gains `gender: RowerGender? = nil, category: RowerCategory? = nil` so existing callers compile; decoding uses `try? decodeIfPresent` for both.
  - `Tokens.Group.seniorMen/.seniorWomen/.noviceMen/.noviceWomen: Color` (same `Color(light:dark:)` pattern as `Tokens.Accent`), and `Tokens.Group.color(_ group: RowerGroup) -> Color?` (nil for `.notSet`).

- [ ] **Step 1: Write the failing tests** in `RowerGroupTests` (Swift Testing):
  - `groupsFromGenderAndCategory`: `.of(gender: .male, category: .senior) == .seniorMen`, `.female/.senior → .seniorWomen`, `.male/.novice → .noviceMen`, `.female/.novice → .noviceWomen`.
  - `missingGenderIsNotSet`: `.of(gender: nil, category: .senior) == .notSet`.
  - `missingCategoryIsNovice`: `.of(gender: .female, category: nil) == .noviceWomen`.
  - `orderAndLabels`: `RowerGroup.allCases.map(\.label) == ["Senior men", "Senior women", "Novice men", "Novice women", "Not set"]`.
  - `decodesWithoutGenderAndCategory`: decoding `{"id":"<uuid>","display_name":"Kate"}` gives `gender == nil`, `group == .notSet`; decoding with `"gender":"F","category":"senior","side":"cox"` gives `.seniorWomen` and `side == .cox`.
- [ ] **Step 2: Run** `RowerGroupTests` (XcodeBuildMCP `test_sim` with `-only-testing:"Rowing PalsTests/RowerGroupTests"`). Expected: FAIL, `RowerGroup` not found.
- [ ] **Step 3: Implement** `RowerGroup`, the `ClubMember` fields and the tokens. In `members()` the first fetch selects `"id, display_name, side, gender, category"`, falling back to the existing two selects.
- [ ] **Step 4: Run** the tests. Expected: PASS. Build the app target: succeeds.
- [ ] **Step 5: Commit** `git add` the four files and the test; message "Rower groups from gender + level, group colours (decision 123)".

### Task 2: Availability rules — week grid and Available-only list

**Files:**
- Create: `Rowing Pals/Core/Services/AvailabilityRules.swift`
- Test: `Rowing PalsTests/AvailabilityRulesTests.swift`

**Interfaces:**
- Consumes: `RowerGroup`, `ClubMember.group`, `Practice`, `PracticeResponse` (`userId`, `answer: .going/.cant/nil`).
- Produces (`nonisolated enum AvailabilityRules`):
  - `enum Cell: Equatable { case available, cant, noAnswer, notInvited }`
  - `struct WeekRow: Identifiable, Equatable { let member: ClubMember; let cells: [Cell]; var id: UUID }` (one cell per practice, in the practices' order)
  - `struct WeekGroup: Identifiable, Equatable { let group: RowerGroup; let rows: [WeekRow]; let canCome: [Int]; var id: RowerGroup }`
  - `struct ListGroup: Identifiable, Equatable { let group: RowerGroup; let people: [AnswerListCard.Person]; let size: Int; var id: RowerGroup }` (`size` = group members invited to this practice; a person's `detail` is the side label, nil for a cox)
  - `static func weekGroups(members: [ClubMember], practices: [Practice], audiences: [UUID: Set<UUID>], responses: [UUID: [PracticeResponse]]) -> [WeekGroup]`
  - `static func availableGroups(for practice: Practice, members: [ClubMember], audience: Set<UUID>, responses: [PracticeResponse]) -> [ListGroup]`
  - Rules: a row exists only for a member invited to ≥1 practice; groups with no rows / nobody available are omitted; groups in `RowerGroup` order; members keep the input order (already by name).

- [ ] **Step 1: Write the failing tests** with 3 practices and members across groups:
  - `groupsInOrderWithRows`: senior women before novice men; each row has 3 cells.
  - `cellsFromAnswers`: `.going → .available`, `.cant → .cant`, no response → `.noAnswer`.
  - `notInvitedCellIsEmpty`: member not in practice 2's audience → `cells[1] == .notInvited`, and `canCome[1]` doesn't count them.
  - `canComeCountsAvailablePerPractice`: e.g. `[2, 0, 1]`.
  - `memberInNoAudienceHasNoRow`, `groupWithNoRowsOmitted`, `noPracticesNoGroups` (empty practices → `[]`).
  - `answerOutsideAudienceIgnored`: a `.going` response from a member not in the audience → not `.available`, not counted, not listed.
  - `availableOnlyByGroup`: `availableGroups` lists only `.going` members; `size` counts invited group members ("4 of 5"); a group with nobody going is omitted.
  - `coxHasNoSideDetail`: a `side == .cox` member's `detail == nil`; a bow-side member's `detail == "Bow side"` (whatever `RowingSide.bow.label` returns).
- [ ] **Step 2: Run** `AvailabilityRulesTests`. Expected: FAIL, `AvailabilityRules` not found.
- [ ] **Step 3: Implement** both functions.
- [ ] **Step 4: Run** the tests. Expected: PASS.
- [ ] **Step 5: Commit** "Availability rules: week by group, available-only list".

### Task 3: Who's available screen (V1)

**Files:**
- Create (each one small `View` struct): `Rowing Pals/DesignSystem/CoxPill.swift`, `Rowing Pals/Features/Calendar/AvailabilityGroupHeader.swift`, `Rowing Pals/Features/Calendar/AvailabilityWeekGroupCard.swift`, `Rowing Pals/Features/Calendar/AvailabilityGroupList.swift`
- Modify: `Rowing Pals/Features/Calendar/AvailabilityView.swift`, `Rowing Pals/Features/Calendar/AvailabilityViewModel.swift`
- Test: `Rowing PalsTests/AvailabilityViewModelTests.swift`

**Interfaces:**
- Consumes: Task 2's `AvailabilityRules`, Task 1's `Tokens.Group.color(_:)`.
- Produces on `AvailabilityViewModel`:
  - `var weekGroups: [AvailabilityRules.WeekGroup]` (over `practices`), `func availableGroups(for: Practice) -> [AvailabilityRules.ListGroup]`
  - `var closedWeekGroups: Set<RowerGroup> = []`, `var closedListGroups: Set<RowerGroup> = []`, `func toggleWeek(_: RowerGroup)`, `func toggleList(_: RowerGroup)`; neither is reset by changing `week` or `selectedId`.
  - `func columnLabel(_ practice: Practice) -> (day: String, part: String)`, e.g. ("Mon", "AM"); AM before 12:00.
  - `lists(for:)` is removed (its only caller is this screen).
- `CoxPill()`: capsule 20 pt tall, 8 pt horizontal padding, "COX" 11 pt bold, `Ink.primary`, `glassSurface(in: Capsule())`; add any new size to `Tokens`. Accessibility label "Cox".
- `AvailabilityGroupHeader(group:, trailing: String, isOpen: Bool, action:)`: 44 pt button, dot in the group colour (none for Not set), label in the section-heading style, trailing text ("5 rowers" / "4 of 5"), chevron rotated 90° when open; accessibility "Senior men, 5 rowers, expanded/collapsed".

- [ ] **Step 1: Write the failing test** `AvailabilityViewModelTests.togglesSurviveWeekChange`: toggle `.seniorMen` in `closedWeekGroups` and `.noviceWomen` in `closedListGroups`, set `week = .this`; both sets are unchanged; toggling again reopens. And `columnLabels`: a 06:30 practice → ("Mon", "AM"), a 14:00 one → ("Wed", "PM").
- [ ] **Step 2: Run** it. Expected: FAIL.
- [ ] **Step 3: Implement** the view model additions, then the views. In `AvailabilityView`, between the caption and "At a glance", add one `AvailabilityGroupHeader` + `AvailabilityWeekGroupCard` per `weekGroups` entry. The card holds the practice heading row (tapping sets `selectedId`; picked column `Accent.brandSoft` fill and brand text), the rows when open (short name "Tom A.", then the cells), and the "Can come" row on `Surface.raised` always. Columns share the width; with more than 9 practices, put the cells in a horizontal `ScrollView` with the name column fixed. Under the picked practice's heading, keep the "Available" heading and count, then `AvailabilityGroupList` (header + card of 44 pt rows: avatar, name, then `CoxPill` for a cox or the side text, then ✓). Remove the "Can’t make it" and "No answer yet" `AnswerListCard`s. Each tick cell's accessibility label: "Tom Ashworth, Mon 06:30, available" (or "can't", "no answer", "not invited"). On wide windows the screen keeps one column in `.readableColumn()`. Replace the footnote text with the Global Constraints copy. Plan boats and Races stay as they are.
- [ ] **Step 4: Run** `AvailabilityViewModelTests`, `ScreenStackDepthTests` and the whole test target. Expected: all pass. Build: succeeds.
- [ ] **Step 5: Screenshot and compare** with canvas V1, folded iPhone and the Duo open (dark and light), using the simulator. The staging account must be signed in. If it's signed out, ask the user to sign in on the simulator; never type a password. Report what differs from the board.
- [ ] **Step 6: Commit** "Who's available by group: week grid, available-only list, COX pill (decision 123)".

### Task 4: Fold rules — which water sessions belong to a practice

**Files:**
- Create: `Rowing Pals/Core/Services/PracticeFold.swift`
- Test: `Rowing PalsTests/PracticeFoldTests.swift`

**Interfaces:**
- Produces (`nonisolated enum PracticeFold`):
  - `static func owner(of session: WaterSession, in practices: [Practice]) -> Practice?`: the practice with `id == session.practiceId` that is not cancelled; else nil.
  - `static func standalone(_ sessions: [WaterSession], practices: [Practice]) -> [WaterSession]`: sessions with no owner.
  - `static func sessions(in practice: Practice, from sessions: [WaterSession]) -> [WaterSession]`: by start time; empty for a cancelled practice.
  - `static func workoutsInside(_ practice: Practice, from workouts: [CoachWorkout], calendar: Calendar) -> [CoachWorkout]`: start time within `[startsAt, endsAt)` (the rule `RowerCalendarViewModel.workouts(during:)` uses; that method then calls this one).

- [ ] **Step 1: Write the failing tests:** `linkedSessionBelongsToPractice`, `unlinkedSessionIsStandalone`, `cancelledPracticeLeavesWaterStandalone`, `practiceOutsideLoadedListLeavesWaterStandalone`, `twoSessionsBothFold` (older data: both returned by `sessions(in:)`), `workoutInsideTimeFolds` / `workoutAtEndTimeDoesNot` (start == `endsAt` is outside).
- [ ] **Step 2: Run** `PracticeFoldTests`. Expected: FAIL.
- [ ] **Step 3: Implement**, and point `RowerCalendarViewModel.workouts(during:)` at `workoutsInside`.
- [ ] **Step 4: Run** `PracticeFoldTests` and `RowerCalendarRulesTests`. Expected: PASS.
- [ ] **Step 5: Commit** "Fold rules: water sessions and workouts that belong to a practice".

### Task 5: Coach Calendar shows boats and workouts inside the practice

**Files:**
- Modify: `Rowing Pals/Features/Calendar/CoachCalendarViewModel.swift`, `Rowing Pals/Features/Calendar/CalendarDaySection.swift`
- Create: `Rowing Pals/Features/Calendar/PracticeCardLink.swift` (a small row inside the practice card: icon, text, chevron, opens a route)
- Test: `Rowing PalsTests/CoachCalendarMonthTests.swift` (add)

**Interfaces:**
- Consumes: `PracticeFold`.
- Produces on `CoachCalendarViewModel`: `waterSessions(on:)` now returns only `PracticeFold.standalone`; `func water(in practice: Practice) -> [WaterSession]`; `func workouts(in practice: Practice) -> [CoachWorkout]`; `func otherWorkouts(on day: Date) -> [CoachWorkout]` (the day's workouts not inside an open practice). `chips(on:)` and `dotCount(on:)` use these, so a folded session adds no chip and no dot. `boatsLine(for:)` is unchanged.

- [ ] **Step 1: Write the failing tests:** `foldedWaterAddsNoChip` (a practice + its linked water session → one chip), `foldedWaterAddsNoDot` (`dotCount == 1`), `standaloneWaterStillAChip`, `waterInPracticeListed` (`water(in:)` returns the session), `workoutInsidePracticeNotOnItsOwn` (`otherWorkouts(on:)` excludes it, `workouts(in:)` includes it).
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.** In `CalendarDaySection`, the day loop uses `otherWorkouts(on:)` and `waterSessions(on:)` (now standalone only). `practiceCard` adds one `PracticeCardLink` per `water(in:)` session (water icon, `boatsLine(for:)`, opens `.waterSession(id)`), and one per `workouts(in:)` workout (stopwatch icon, the workout's title, opens the same route the workout card opens today). These sit beside the existing card button, not inside it. The empty-day check counts the same lists.
- [ ] **Step 4: Run** the coach calendar tests and `ScreenStackDepthTests`. Expected: PASS. Screenshot a day with a practice that has boats, folded and Duo, and say what differs.
- [ ] **Step 5: Commit** "Coach Calendar: boats and workouts inside their practice".

### Task 6: Rower Calendar shows the boats inside the practice

**Files:**
- Modify: `Rowing Pals/Features/Calendar/RowerCalendarViewModel.swift`, `Rowing Pals/Features/Calendar/RowerSessionRow.swift`, `Rowing Pals/Features/Calendar/RowerDayCard.swift`, `Rowing Pals/Features/Calendar/RowerCalendarRules.swift` (wide default detail)
- Test: `Rowing PalsTests/RowerCalendarRulesTests.swift` (add)

**Interfaces:**
- Consumes: `PracticeFold`.
- Produces on `RowerCalendarViewModel`: `water(on:)` returns only rows whose session has no owner; `func water(in practice: Practice) -> [WaterRow]`; `WaterRow.foldedDetail: String`, which is `detail` when `myBoat != nil`, else "Boats planned". `count(on:)` and `chips(on:)` follow `water(on:)`. The wide layout's default detail never picks a folded session (`RowerCalendarRules` gets the same rule).

- [ ] **Step 1: Write the failing tests:** `foldedWaterNotCounted` (practice + linked session → `count == 1`, one chip), `foldedDetailShowsSeat` ("You’re at stroke in M1 four" kept), `foldedDetailWithoutSeat` ("Boats planned"), `wideDefaultIsThePracticeNotItsWater`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.** `RowerSessionRow` is no longer one single `Button`. The practice part keeps opening `.practice(id)`. Under it, one tappable line per `water(in:)` row shows `foldedDetail` in brand when seated, else secondary, and opens the same route `RowerWaterRow` opens. The two taps are siblings, not nested. The Available/Can't control is unchanged.
- [ ] **Step 4: Run** the rower calendar tests and `ScreenStackDepthTests`. Expected: PASS. Screenshot the rower Calendar day with a boats-planned practice, folded and Duo.
- [ ] **Step 5: Commit** "Rower Calendar: your seat inside the practice".

### Task 7: Share-week picture folds water into the practice row

**Files:**
- Modify: `Rowing Pals/Core/Services/ShareCardRules.swift`
- Test: `Rowing PalsTests/ShareCardRulesTests.swift`

**Interfaces:**
- Consumes: `PracticeFold`. `weekRows(...)` keeps its signature.

- [ ] **Step 1: Write the failing tests:** replace `waterFollowsItsLinkedPractice` with `linkedWaterFoldsIntoPracticeRow`. A practice at Boathouse plus its session with `meetAt "06:15"` gives one row, `id` "practice-…", detail "Boathouse · Boats planned · meet 06:15". A practice that's hidden for this audience takes its water with it (no rows). Add `standaloneWaterKeepsItsRow` (title "Water", detail "meet …") and `linkedWaterWithoutMeetTime` (detail "Boathouse · Boats planned").
- [ ] **Step 2: Run** `ShareCardRulesTests`. Expected: FAIL.
- [ ] **Step 3: Implement.** The practice row's detail is `[place, boats]` joined with " · ", where `boats` is "Boats planned" plus " · meet \(meetAt)" from the first folded session that has one. The water loop iterates `PracticeFold.standalone` only.
- [ ] **Step 4: Run** `ShareCardRulesTests` and `ShareWeekViewModelTests`. Expected: PASS.
- [ ] **Step 5: Commit** "Share picture: boats planned on the practice row".

### Task 8: Web week folds water into the practice

**Files:**
- Modify: `web/src/week/weekService.ts`, `web/src/week/buildWeek.ts`, the practice row component that renders `kind: "practice"` items (the one `DayCard.tsx` uses), `web/src/week/WaterRow.tsx` only if shared styling moves
- Test: `web/src/week/buildWeek.test.ts`

**Interfaces:**
- Produces: `WeekWater` gains `practiceId: string | null`. The `kind: "practice"` item gains `boats: WeekWater[]`. `buildWeek` puts a session whose `practiceId` matches a non-cancelled practice in the data into that practice's `boats`, not as a `kind: "water"` item.

- [ ] **Step 1: Write the failing tests:** `water linked to a practice is inside it, not its own item` (one practice item with `boats.length === 1`, no water item), `water linked to a cancelled practice stays its own item`, `water with no practice stays its own item`.
- [ ] **Step 2: Run** `cd web && npm test -- buildWeek`. Expected: FAIL.
- [ ] **Step 3: Implement.** `weekService` selects `practice_id` too, maps it to `practiceId`, and keeps the existing `detail` (`waterDetail`). The practice row renders one sub-line per boat: the seat text in brand when it starts with "You’re", otherwise "Boats planned".
- [ ] **Step 4: Run** `cd web && npm test` and `npm run build`. Expected: all pass, the build succeeds.
- [ ] **Step 5: Commit** "Web week: boats inside the practice".

### Task 9: Docs, checklist, full verification

**Files:**
- Modify: `docs/design/v2-decisions.md` (add row 123), `CLAUDE.md` (Current focus: one paragraph at the top), `docs/design/v4/` only if a board is copied in (not required)
- Create: `docs/testing/whos-available-by-group.md`

- [ ] **Step 1: Write decision 123** in the same table style as 122. Quote the user's words from the spec, describe what was built, and note "No migration. Checklist `docs/testing/whos-available-by-group.md`".
- [ ] **Step 2: Write the phone checklist.** Give click-by-click steps (the user's rule) covering:
  - the four group cards and their colours
  - opening and closing in both places
  - the empty cells for a squad that wasn't invited
  - tapping a practice heading
  - Available only, with no "Can't make it" or "No answer yet"
  - the COX pill on the right
  - Plan boats, then the coach Calendar showing one practice card with its boats line
  - the rower Calendar showing the seat inside the practice
  - the share picture saying "Boats planned"
  - the web page showing the seat inside the practice
  - a cancelled practice keeping its water session
  - the Duo, open and folded

  List the additions beyond the canvas: the "Not set" group, sideways scroll past 9 practices, empty cells for not-invited rowers, and workouts folded into the coach's practice card.
- [ ] **Step 3: Run the whole Swift test target, `cd web && npm test`, and build for the simulator.** Report the actual results.
- [ ] **Step 4: Commit** the docs; then follow the user's standing rule: once verified, merge, delete the branch and push.
