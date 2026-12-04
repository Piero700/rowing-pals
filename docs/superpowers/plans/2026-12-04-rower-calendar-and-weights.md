# Rower Calendar month view, weights and mixed sessions — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The rower's Calendar becomes a month with the week you're in opened up (decision 114), and coaches can set weights and mixed (circuit) sessions with a plan (decision 115).

**Architecture:** Weights and mixed sessions are practices with a `kind`, an ordered `plan` (exercises and erg pieces) and `rounds`, saved by a new `set_practice_plan` RPC after the existing create/update RPCs. The rower Calendar keeps its view model's loading and answering, widened from one week to the visible month grid, and is rebuilt from small `View` structs.

**Tech Stack:** SwiftUI (iOS 26), Swift Testing, Supabase Postgres (plpgsql RPCs).

**Spec:** `docs/superpowers/specs/2026-12-04-rower-calendar-and-weights-design.md` (correction: the migration goes in `MIGRATIONS` only; `docs/schema.sql` is the base the production script adds migrations to, so it is not edited).

## Global Constraints

- Tokens only in views (`DesignSystem/Tokens.swift`); no hard-coded colours, sizes or spacing.
- Every numeral tabular (`.tabularNumerals()` / `.monospacedDigit()`).
- No gradients. Grouped rows (`GroupedSection`, `GroupedRow`, `CardLinkRow`, 12 pt cards, 44 pt rows, Save top right).
- Helper text with `.guidance()` / `GuidedText`; never on errors or facts needed to use a screen.
- Session kinds keep one colour job: brand for sessions (erg, land, water, weights, mixed), `Accent.rank` for races, `Accent.success` Available, `System.error` Can't, `Ink.faint` unanswered.
- Small `View` structs, not deep `some View` helpers (ScreenStackDepthTests, 700 KB).
- No force-unwrap outside tests; one type per file; `@Observable`; async/await.
- Icons only through `docs/design/tools/rp_icons.py` (regenerates the RPIcon files).
- Every migration listed in `MIGRATIONS` in `scripts/build-production-sql.sh`.
- UK English copy; "rate", "split", "metres". Times typed with `DurationTextField`.
- Never edit `project.pbxproj`; files go in the synchronised folders.

## Review Focus

1. **Before the migration has run on staging**, the Calendar, practice screens and coach Calendar still load — test: `Practice` decodes JSON without `kind`/`plan`/`rounds` as `.practice`, `[]`, `1`.
2. **A Sunday-start club** gets Sunday-first weeks — test `monthWeeks` with `.sunday`.
3. **A month spilling into the next** (Dec 2026 runs to Sun 3 Jan) — test `monthWeeks` Dec 2026 = 5 weeks, Mon 30 Nov … Sun 3 Jan; selecting 1 Jan moves the month.
4. **More than three sessions on a day** — test `visible` returns 3 shown, overflow 1.
5. **Unknown plan item from a newer app** — test a plan `[{"type":"swim"},{exercise}]` decodes to 1 item and the practice still decodes.

---

### Task 1: Database — kind, plan, rounds and `set_practice_plan`

**Files:** Create `docs/migrations/2026-12-04-weights-mixed-sessions.sql`; modify `scripts/build-production-sql.sh` (append to `MIGRATIONS`); regenerate `docs/production/production-setup.sql`.

- [ ] **Step 1:** Migration: the three `alter table practices` lines from the spec (kind check `('practice','weights','mixed')`, plan jsonb array ≤ 30, rounds 1–20) and `set_practice_plan(p_practice uuid, p_rest_of_series boolean, p_kind text, p_plan jsonb, p_rounds int) returns void`, security definer: coach of the practice's club only ("Only your club's coaches can change practices."), validates kind/plan/rounds, targets the practice plus (rest of series) every later uncancelled one in its series exactly as `update_practice` does, sets kind/plan/rounds; `grant execute … to authenticated`. Header comment with decision 115 and "run on staging before weights/mixed sessions can be saved".
- [ ] **Step 2:** Append to `MIGRATIONS`; run `zsh scripts/build-production-sql.sh` → exit 0 and `set_practice_plan` present in the output file.
- [ ] **Step 3:** Commit.

### Task 2: Models and plan rules

**Files:** Create in `Rowing Pals/Core/Models/`: `PracticeKind.swift`, `PlanItem.swift`, `PlanEntry.swift`, `PlanExercise.swift`, `PlanErgPiece.swift`, `ExerciseLoad.swift`; `Rowing Pals/Core/Services/PlanRules.swift`. Modify `Core/Models/Practice.swift`. Test `Rowing PalsTests/PlanRulesTests.swift`.

**Interfaces (produces):**
- `enum PracticeKind: String, Codable, CaseIterable, Hashable { case practice, weights, mixed }`; `defaultTitle` ("Practice"/"Weights"/"Circuits"); `newTitle` ("New practice"/"New weights session"/"New mixed session"); `editTitle` ("Edit practice"/"Edit weights session"/"Edit mixed session").
- `struct PlanExercise: Codable, Hashable { enum Unit: String, Codable { case reps, seconds }; var name: String; var sets: Int; var reps: Int; var unit: Unit; var load: ExerciseLoad?; var note: String? }`
- `struct ExerciseLoad: Codable, Hashable { enum Kind: String, Codable { case kg, percent, bodyweight }; var kind: Kind; var value: Double? }`
- `struct PlanErgPiece: Codable, Hashable { enum Measure: String, Codable { case time, distance }; var measure: Measure; var value: Int; var rate: Int?; var note: String? }` (value: ms or metres)
- `enum PlanItem: Codable, Hashable { case exercise(PlanExercise), erg(PlanErgPiece) }` — flat JSON with `"type"`; `static func lossyList(from decoder container)` used by `Practice` to skip unknown types.
- `struct PlanEntry: Identifiable, Hashable { let id: UUID; var item: PlanItem }` (editor only).
- `Practice` gains `kind: PracticeKind`, `plan: [PlanItem]`, `rounds: Int` (defaults `.practice`, `[]`, `1`; memberwise init gets defaulted params).
- `enum PlanRules`: `detail(_:) -> String`, `title(_:) -> String` (name / "Erg"), `summary(_ practice:) -> String?`, `heading(_ practice:) -> String` ("Plan" / "3 rounds of" — rounds 1 → "Plan").

- [ ] **Step 1: Failing tests:** detail: 4×6 @70% → `"4 × 6 · 70%"`; 3×8 40 kg → `"3 × 8 · 40 kg"`; 42.5 kg → `"3 × 8 · 42.5 kg"`; 3×45 s bodyweight → `"3 × 45 s · Bodyweight"`; 3×10 no load → `"3 × 10"`; erg 1_200_000 ms rate 20 → `"20:00 · rate 20"`; erg 2000 m → `"2,000 m"`. summary: weights 5 items → `"5 exercises"`, 1 → `"1 exercise"`, mixed rounds 3 → `"3 rounds"`, practice → nil. heading mixed 3 → `"3 rounds of"`. Round trip equal, JSON has `"type":"exercise"`. Review Focus 1 and 5.
- [ ] **Step 2:** Run only PlanRulesTests → FAIL.
- [ ] **Step 3:** Implement (kg drops ".0"; distance grouped; time via the app's existing duration formatter).
- [ ] **Step 4:** PASS. **Step 5:** Commit.

### Task 3: Saving the plan, and the dumbbell icon

**Files:** `Core/Services/CalendarService.swift`; `docs/design/tools/rp_icons.py` + regenerated `DesignSystem/RPIcon*.swift`.

**Interfaces:** `PracticeDraft` gains `kind = .practice`, `plan: [PlanItem] = []`, `rounds = 1`. `static func setPracticePlan(_ id: UUID, restOfSeries: Bool, kind: PracticeKind, plan: [PlanItem], rounds: Int) async throws` (RPC `set_practice_plan`). `createPractice` calls it with `restOfSeries: true` when `draft.kind != .practice`; `updatePractice` with its `restOfSeries` when `draft.kind != .practice`. `RPIcon.dumbbell` ("A weights or mixed session").

- [ ] **Step 1:** Icon via the script; `case dumbbell` present once.
- [ ] **Step 2:** Service; build → BUILD SUCCEEDED. **Step 3:** Commit.

### Task 4: Creating weights and mixed sessions

**Files:** `Core/Navigation/AppRoute.swift` (`case newPlannedPractice(PracticeKind, Date)`), `App/RouteHost.swift`, `Features/Coaching/NewSessionSheet.swift`, `Features/Calendar/CalendarAddSheet.swift`, `Features/Calendar/PracticeEditorView.swift`, `Features/Calendar/PracticeEditorViewModel.swift`; create `Features/Calendar/PracticePlanSection.swift`, `PlanExerciseEditor.swift`, `PlanErgPieceEditor.swift`. Tests in `PlanRulesTests`.

**Interfaces:**
- `PracticeEditorView(practiceId: UUID?, day: Date?, kind: PracticeKind = .practice)`; an existing practice's kind wins.
- `PracticeEditorViewModel`: `kind`, `plan: [PlanEntry]`, `rounds`; `static let titles = ["Water", "Erg", "Land training"]`; `static func planProblem(kind: PracticeKind, plan: [PlanItem]) -> String?` → weights empty "Add at least one exercise."; mixed empty "Add at least one exercise or erg piece."; else nil; feeds `problem`.
- Menus (after Water session in + New; after Practice in Add to a day): `.dumbbell` "Weights session" — "In the gym: a time and place, and the exercises with sets, reps and loads. Rowers say if they can come."; `.dumbbell` "Mixed session" — "Circuits: erg pieces and exercises in order, repeated for a number of rounds. Rowers say if they can come."
- `PracticePlanSection(kind: PracticeKind, plan: Binding<[PlanEntry]>, rounds: Binding<Int>)`: header "Plan"; rows title left / detail right, tap edits; delete and reorder; `CardLinkRow` "Add exercise" (+ "Add erg piece" for mixed); mixed: "Rounds" row with a Stepper 1…20.
- `PlanExerciseEditor(exercise: PlanExercise?, onSave:)` and `PlanErgPieceEditor(piece: PlanErgPiece?, onSave:)` sheets as the spec, Save top right (disabled until valid).

- [ ] **Step 1: Failing tests:** `planProblem` four cases; `titles` has neither "Weights" nor "Circuits".
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS + build + `ScreenStackDepthTests`. **Step 5:** Commit.

### Task 5: Showing the plan

**Files:** create `Features/Calendar/PracticePlanCard.swift`; modify `RowerPracticeView.swift`, `CoachCalendarView.swift`.

`PracticePlanCard(practice:)`: `GroupedSection(header: PlanRules.heading(practice))`, a row per item (title left, detail right tabular, note under). Shown when the plan isn't empty. Coach Calendar practice rows show `.dumbbell` and `PlanRules.summary`.

- [ ] **Step 1:** Implement; build; `ScreenStackDepthTests` PASS. **Step 2:** Commit.

### Task 6: Rower Calendar — month with your week opened

**Files:** modify `Core/Services/CalendarRules.swift`, `Features/Calendar/RowerCalendarViewModel.swift`, `RowerCalendarView.swift`, `DesignSystem/Tokens.swift` (`Tokens.Calendar`: chip height, chip radius, open-week min height, dot size); create in `Features/Calendar/`: `RowerCalendarRules.swift`, `RowerDayChipModel.swift`, `RowerMonthCard.swift`, `RowerOpenWeekRow.swift`, `RowerWeekRow.swift`, `RowerDayChip.swift`, `RowerDayCard.swift`, `RowerSessionRow.swift`, `RowerWaterRow.swift`, `RowerWorkoutRow.swift`, `RowerEventCard.swift`, `RowerAnswerBanner.swift`. Tests `CalendarRulesTests`, new `RowerCalendarRulesTests`.

**Interfaces:**
- `CalendarRules.monthWeeks(containing: Date, calendar: Calendar) -> [[Date]]`.
- `struct RowerDayChipModel: Hashable { enum Kind: Hashable { case session(RPIcon), race }; enum Mark { case available, cant, open, attended, missed, none }; let time: String?; let kind: Kind; let mark: Mark }`.
- `enum RowerCalendarRules`: `icon(for: Practice) -> RPIcon` (weights/mixed `.dumbbell`, title "Water" `.water`, else `.stopwatch`); `mark(answer: PracticeAnswer?, attendance: RegisterMark?, isPast: Bool) -> Mark`; `visible(_: [RowerDayChipModel], max: Int = 3) -> (shown: [RowerDayChipModel], overflow: Int)`; `orderedChips(races: [RowerDayChipModel], timed: [(Date, RowerDayChipModel)]) -> [RowerDayChipModel]` (races first, then by time).
- View model: `month`, `selectedDay`, `openWeekStart`; `select(_:)`, `moveMonth(by:)`, `goToToday()`, `weeks`, `chips(on:)`, `events(on:)`, `marks`; load over the grid range; banner over this week and next (`bannerOpen`, `bannerAnswered`, `bannerRest`).
- View: header; banner; month card (title, ‹ ›, Today, initials, open week + compact weeks, key `.guidance()`); selected day card; races; footnote `.guidance()`.

- [ ] **Step 1: Failing tests:** `monthWeeks` Dec 2026 Monday: 5 weeks, first Mon 30 Nov, last Sun 3 Jan; Sunday start: first Sun 29 Nov, last Sat 2 Jan; Feb 2027 Monday: 4 weeks. `visible` 4 → 3 + 1. `mark` four cases. `icon` three cases. `orderedChips` puts a race first.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS, `ScreenStackDepthTests` PASS, build. **Step 5:** Commit.

### Task 7: Check in the simulator, docs, canvas, merge

- [ ] **Step 1:** Simulator (iPhone 17): screenshots of the rower Calendar (month, open week, another week opened, selected day), + New sheet, Calendar Add sheet, weights and mixed editors, exercise and erg sheets; compare with the canvas, note differences.
- [ ] **Step 2:** Whole suite → all PASS (report counts).
- [ ] **Step 3:** `docs/design/v2-decisions.md` rows 114–115 quoting the user; `CLAUDE.md` current focus; `docs/testing/rower-calendar-and-weights.md` (staging migration first, click-by-click); canvas: RowerCalendar board = idea 1 built, new boards for the weights/mixed editor and the rower's plan; copies in `docs/design/v4/`.
- [ ] **Step 4:** Commit; merge into `main`, push, delete the branch.
