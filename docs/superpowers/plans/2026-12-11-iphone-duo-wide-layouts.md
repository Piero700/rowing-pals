# iPhone Duo Wide Layouts Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** When a window is at least 700 pt wide (the unfolded iPhone Duo), every tab shows side-by-side panes with no dead space, the crew boat is drawn bigger across the full width with a 2k on every seat, and the coach calendar fills the screen with named sessions in each day.

**Architecture:**
- The shell measures its own width and puts a `LayoutWidth` value in the environment.
- Most tabs are wrapped in a generic `AdaptiveSplit`. On wide screens it catches certain `navigate` routes from the list and shows them in a detail pane, using `RouteDestination` (the screen switch pulled out of `RouteHost`) instead of a full-screen cover.
- Screens that need a different arrangement get their own small `…WideView` / `…WideLayout` struct beside the phone one, sharing the view model: Boats, Coach calendar, Coach rower page, Post, Rankings tests and Profile.
- The phone layouts stay as they are, except for the 2k on seats and drag-to-seat.

**Tech Stack:** SwiftUI (iOS 27), Swift Testing (`import Testing`, `#expect`), Supabase Swift client, XcodeBuildMCP for builds.

**Spec:** `docs/superpowers/specs/2026-12-11-iphone-duo-wide-layouts-design.md` (approved 2026-12-11). Mockup: `.superpowers/brainstorm/54795-1797018824/content/duo-layouts-v2.html`. The spec's Boats section supersedes the mockup's Boats picture: the boat runs across the top, with three columns below.

## Global Constraints

- Wide means a window width of **at least 700 pt** (`Tokens.Wide.breakpoint = 700`). Measure it from the window. Never use `UIScreen`, idiom, orientation or size class.
- **Tokens only**: every width, spacing, count and colour comes from `DesignSystem/Tokens.swift`. All numerals use `.monospacedDigit()`. No gradients. No force-unwraps outside tests.
- UK English copy. Domain words: split, rate, piece, erg.
- One type per file, named after the type. Build screens from small `View` structs: `ScreenStackDepthTests` fails any screen past 700 KB of stack.
- Never hand-edit `project.pbxproj`; new files go in the synchronised folders.
- `Features/` may use `Core/` and `DesignSystem/` only, and no feature imports another. Cross-feature composition happens in `App/` (the shells and `RouteHost`).
- Swipe-back (decision 61) stays on everything still pushed through `RouteHost`.
- The folded / compact layout must look exactly as today, except for the 2k on seats and drag-to-seat in `CrewBoatView`.
- Selections (the boat, day, rower, post, test) survive fold and unfold. Keep them in state that exists in both layouts.
- Saving boats: taps and drags only change a draft; **one Save stores every changed boat**; picking another boat or leaving the Boats tab with unsaved changes asks "Save changes?" (Save / Discard / Cancel); a part-way failure shows the error and keeps the unsaved drafts.
- Drag rules: "Can't make it" rowers can't be dropped onto a seat; moves and swaps between boats only work between boats of the **same water session**; saved boats and session boats never exchange rowers.
- Test command (one suite): `xcodebuild test -project "Rowing Pals.xcodeproj" -scheme "Rowing Pals" -destination 'platform=iOS Simulator,name=iPhone Duo' -only-testing:"Rowing PalsTests/<Suite>"`, or XcodeBuildMCP `test_sim` with the same `-only-testing` extra argument.

## Review Focus

1. **Folding mid-edit in Boats:** a draft with two changed boats survives fold → unfold, and Save still stores both. The test goes in Task 9: `BoatsWorkspaceTests.draftSurvivesLayoutChange`.
2. **A selected item disappears:** if the selected post is deleted, a rower leaves the club or a boat is deleted, the detail pane falls back to the default and never shows a blank or a crash. The tests are in Task 2 (`AdaptiveSplitRulesTests.staleSelectionFallsBack`) and Task 9 (`deletedSelectedBoatFallsBack`).
3. **Width right at the breakpoint:** 699.5 pt is compact and 700 pt is wide. A window resized live across 700 pt swaps layouts without losing the selection. The test goes in Task 1 (`LayoutWidthTests.boundary`).
4. **A calendar day with many items:** six or more items show the first ones that fit, then "+N", and never overflow the cell. The test goes in Task 7 (`DayChipTests.overflowShowsPlusCount`).
5. **Rowers with no prediction:** they show no 2k on the seat, aren't counted in averages, and sort last in Not seated. An all-empty crew shows "—" averages. The tests go in Task 8 (`CrewRulesTests.noPredictionIsSkipped`, `emptyCrewShowsDash`).

---

### Task 1: Width detection, wide tokens and the capped tab bar

**Files:**
- Create: `Rowing Pals/DesignSystem/LayoutWidth.swift`
- Modify: `Rowing Pals/DesignSystem/Tokens.swift` (add `enum Wide` inside `Tokens`)
- Modify: `Rowing Pals/DesignSystem/FloatingTabBar.swift:60-80` (cap the width when wide)
- Modify: `Rowing Pals/App/RootView.swift` and `Rowing Pals/App/CoachRootView.swift` (measure the width, inject it)
- Test: `Rowing PalsTests/LayoutWidthTests.swift`

**Interfaces:**
- Produces:
  - `enum LayoutWidth: Equatable { case compact, wide; init(width: CGFloat) }`
  - `EnvironmentValues.layoutWidth: LayoutWidth` (default `.compact`)
  - `extension View { func measuresLayoutWidth() -> some View }`: measures with `onGeometryChange(for: CGFloat.self)` and sets the environment value for its content.
  - `Tokens.Wide` (every later task uses these names):
    - `breakpoint: CGFloat = 700`
    - `tabBarMaxWidth: CGFloat = 420`
    - `formMaxWidth: CGFloat = 600`
    - `paneGap: CGFloat = 12`
    - Pane widths:
      - `listPaneWidth: CGFloat = 300`
      - `narrowPaneWidth: CGFloat = 220`
      - `feedListWidth: CGFloat = 235`
      - `sidePaneWidth: CGFloat = 255`
      - `rankingsListWidth: CGFloat = 200`
      - `profileLeftWidth: CGFloat = 240`
      - `boatsListWidth: CGFloat = 190`
      - `unseatedWidth: CGFloat = 170`
    - `crewSeatSpacingMax: CGFloat = 112`
    - `notepadBesideResultsMin: CGFloat = 640`
    - Column counts:
      - `profileBestsColumns = 4`
      - `profilePostsColumns = 5`
      - `testTileColumns = 2`
      - `coachPostsColumns = 3`
    - `calendarChipFont`: an 11 pt caption built from Typography

- [ ] **Step 1: Write the failing tests**

```swift
struct LayoutWidthTests {
    @Test func boundary() {
        #expect(LayoutWidth(width: 699.5) == .compact)
        #expect(LayoutWidth(width: 700) == .wide)
        #expect(LayoutWidth(width: 402) == .compact)   // iPhone 17 Pro portrait
        #expect(LayoutWidth(width: 951) == .wide)      // Duo inner screen
    }
}
```

- [ ] **Step 2: Run it; it should fail because `LayoutWidth` is not defined.**
- [ ] **Step 3: Implement `LayoutWidth`, the environment key and `measuresLayoutWidth()`.** Apply it to the outermost view in `RootView.body` and `CoachRootView.body`. `fullScreenCover` content does not inherit custom environment values, so also apply `.measuresLayoutWidth()` inside `RouteHost` and `PostSheetView`.
- [ ] **Step 4: Cap the bar in `FloatingTabBar`.** When `layoutWidth == .wide`, add `.frame(maxWidth: Tokens.Wide.tabBarMaxWidth)` to the pill-and-Log `HStack`, centred, and drop the side insets. The compact path is unchanged.
- [ ] **Step 5: Run `LayoutWidthTests`; they should pass. Build the app.**
- [ ] **Step 6: Commit** with the message `Wide layouts: width detection, Wide tokens, capped tab bar (decision 118)`.

---

### Task 2: `RouteDestination` and the generic `AdaptiveSplit`

**Files:**
- Create: `Rowing Pals/App/RouteDestination.swift`: the `switch` currently in `RouteHost.destination(_:)` (RouteHost.swift:80 onwards), moved verbatim into `struct RouteDestination: View { let route: AppRoute }`. `RouteHost` calls it.
- Create: `Rowing Pals/App/AdaptiveSplit.swift`, `Rowing Pals/App/AdaptiveSplitRules.swift`, `Rowing Pals/App/SplitKind.swift`
- Create: `Rowing Pals/DesignSystem/DefaultDetailRoute.swift`: a preference key for the default detail, and an environment key for "does this selection still exist".
- Test: `Rowing PalsTests/AdaptiveSplitRulesTests.swift`

**Interfaces:**
- Produces:
  - `enum SplitKind { case feed, rowerCalendar, coachRowers, coachWorkouts }`
  - `enum AdaptiveSplitRules`:
    - `static func capturesInDetail(_ route: AppRoute, kind: SplitKind) -> Bool`
    - `static func shownDetail(selected: AppRoute?, fallback: AppRoute?, stillExists: (AppRoute) -> Bool) -> AppRoute?`
  - Captured routes per kind:
    - feed: `.post`
    - rowerCalendar: `.practice`, `.event`, `.rowerWaterSession`
    - coachRowers: `.coachRower`
    - coachWorkouts: `.workoutResults`, `.notepad`, `.notebook`
  - Every other route passes through to the shell's `navigate`.
  - `struct AdaptiveSplit<List: View>: View`:
    - `init(kind: SplitKind, listWidth: CGFloat, @ViewBuilder list: () -> List)`
    - Compact: the list alone, with the parent `navigate` untouched.
    - Wide: an `HStack(spacing: Tokens.Wide.paneGap)` holding the list (its `\.navigate` overridden to select captured routes) and `RouteDestination(route: shown)`, which uses the **parent** navigate.
    - The selection is `@State var selected: AppRoute?`, owned by `AdaptiveSplit`, so it survives fold.
  - `extension View { func defaultDetail(_ route: AppRoute?) -> some View; func detailExists(_ check: @escaping (AppRoute) -> Bool) -> some View }`, both read by `AdaptiveSplit`.
  - `RouteHost.drawsOwnChrome(_:)` becomes `static` and internal so the detail pane can hide its nav bar the same way.

- [ ] **Step 1: Write the failing tests**

```swift
struct AdaptiveSplitRulesTests {
    let id = UUID()
    @Test func feedCapturesPostOnly() {
        #expect(AdaptiveSplitRules.capturesInDetail(.post(id), kind: .feed))
        #expect(!AdaptiveSplitRules.capturesInDetail(.profile(id), kind: .feed))
        #expect(!AdaptiveSplitRules.capturesInDetail(.checkSplits(sessionId: id), kind: .feed))
    }
    @Test func coachWorkoutsCapturesResultsNotepadNotebook() {
        #expect(AdaptiveSplitRules.capturesInDetail(.workoutResults(id), kind: .coachWorkouts))
        #expect(AdaptiveSplitRules.capturesInDetail(.notepad(id), kind: .coachWorkouts))
        #expect(AdaptiveSplitRules.capturesInDetail(.notebook, kind: .coachWorkouts))
        #expect(!AdaptiveSplitRules.capturesInDetail(.editWorkout(id), kind: .coachWorkouts))
    }
    @Test func rowerCalendarCapturesPracticeEventWater() {
        #expect(AdaptiveSplitRules.capturesInDetail(.practice(id), kind: .rowerCalendar))
        #expect(AdaptiveSplitRules.capturesInDetail(.event(id), kind: .rowerCalendar))
        #expect(AdaptiveSplitRules.capturesInDetail(.rowerWaterSession(id), kind: .rowerCalendar))
    }
    @Test func staleSelectionFallsBack() {
        let gone = AppRoute.post(UUID()), fallback = AppRoute.post(id)
        #expect(AdaptiveSplitRules.shownDetail(selected: gone, fallback: fallback, stillExists: { $0 == fallback }) == fallback)
        #expect(AdaptiveSplitRules.shownDetail(selected: nil, fallback: nil, stillExists: { _ in true }) == nil)
    }
}
```

- [ ] **Step 2: Run them; they should fail.**
- [ ] **Step 3: Implement the rules, `RouteDestination`, `AdaptiveSplit`, `defaultDetail` and `detailExists`.** `RouteDestination` is a pure move, so `RouteHost` behaves identically. The detail pane runs `RouteDestination` inside its own `NavigationStack`. When `shown` is nil, the pane shows the existing empty-state style.
- [ ] **Step 4: Run the tests; they should pass. Build, then run the app once compact to confirm every route still opens as before.**
- [ ] **Step 5: Commit** with the message `Wide layouts: RouteDestination and AdaptiveSplit`.

---

### Task 3: Capped forms and two-column Settings

**Files:**
- Create: `Rowing Pals/DesignSystem/ReadableColumn.swift`: `extension View { func readableColumn() -> some View }`, which applies `frame(maxWidth: Tokens.Wide.formMaxWidth)` centred when wide and does nothing when compact.
- Modify: `Rowing Pals/App/RouteHost.swift`: wrap `RouteDestination` in `.readableColumn()` unless `RouteHost.hasWideLayout(route)`. `hasWideLayout` is true for `.post`, `.coachRower`, `.workoutResults`, `.notepad`, `.notebook`, `.sessionBoat`, `.savedBoat` and `.profile`.
- Modify: `Rowing Pals/Features/Settings/SettingsView.swift`: when wide, lay its existing section structs out in two `VStack` columns (`HStack(alignment: .top)`), splitting the sections in order at the half-way point. The sheet uses `.presentationSizing(.page)` when wide.
- Modify: `Rowing Pals/Features/Capture/ReviewSheetView.swift` and `PostSheetView.swift`: `.readableColumn()` on the scrolling form only, not on the camera.
- Test: `Rowing PalsTests/SettingsStackDepthTests.swift`, a new case `settingsWideStaysInsideStack`, built with `.environment(\.layoutWidth, .wide)`.

- [ ] **Step 1:** Add the failing stack test, which uses the same probe and limit as the existing Settings test.
- [ ] **Step 2:** Implement `readableColumn()`, the `RouteHost` wrapping and the Settings two columns.
- [ ] **Step 3:** Run `SettingsStackDepthTests` and `ScreenStackDepthTests`; they should pass. Build.
- [ ] **Step 4:** Commit with the message `Wide layouts: capped form column, two-column Settings`.

---

### Task 4: Feed beside the open post

**Files:**
- Modify: `Rowing Pals/App/RootView.swift`: `tab(.feed) { AdaptiveSplit(kind: .feed, listWidth: Tokens.Wide.feedListWidth) { FeedView(...) } }`.
- Modify: `Rowing Pals/Features/Feed/FeedView.swift`: `.defaultDetail(firstPost.map { .post($0.sessionId) })` and `.detailExists { … }`, using the loaded posts.
- Create: `Rowing Pals/Features/Feed/PostDetailWideLayout.swift`, taking the same view model as `PostDetailView`:
  - A photos column (`maxHeight: .infinity`): the existing hero, selfie inset, sideways strip and zoom, reused.
  - An info column: the existing author row, total card, splits or rep table, and comments, with the composer inline at the foot of this column.
- Modify: `Rowing Pals/Features/Feed/PostDetailView.swift`: `if layoutWidth == .wide { PostDetailWideLayout(viewModel:) } else { existing }`. Pull the existing sections into small structs so both layouts reuse them, without duplicating them.
- Test: add `case postWide` to `ScreenStackDepthTests.Screen`, building `PostDetailView(sessionId:)` with `.environment(\.layoutWidth, .wide)`.

- [ ] **Step 1:** Add the `postWide` stack case. It guards against stack regressions.
- [ ] **Step 2:** Implement the wide post layout and the feed split.
- [ ] **Step 3:** Run the tests. Build and run on the iPhone Duo with the device unfolded:
  - Tap a post; it opens on the right.
  - Tap the author; their profile opens full screen with swipe-back.
  - Fold; the feed shows as today.
  - Unfold; the same post is still selected.
- [ ] **Step 4:** Commit with the message `Wide layouts: Feed beside the open post`.

---

### Task 5: Coach Rowers and the rower page as a grid of cards

**Files:**
- Modify: `Rowing Pals/App/CoachRootView.swift`: wrap the Rowers tab in `AdaptiveSplit(kind: .coachRowers, listWidth: Tokens.Wide.narrowPaneWidth)`.
- Modify: `Rowing Pals/Features/Coaching/CoachRowersView.swift`: `.defaultDetail` set to the first rower in the current filter, and `.detailExists` set to whether the id is in the filtered roster.
- Create: `Rowing Pals/Features/Coaching/CoachRowerWideLayout.swift`, a card grid:
  - Header with prediction across the full width.
  - Row 1: the effort chart (weight 1.4) beside a **This week** card (volume, sessions, attendance, flags, from the existing view model).
  - Row 2: coach marks plus personal bests, beside recent posts in `Tokens.Wide.coachPostsColumns`.
- Modify: `Rowing Pals/Features/Coaching/CoachRowerView.swift`: the wide layout when wide.
- Test: a `coachRowerWide` stack case.

- [ ] **Step 1:** Add the stack case.
- [ ] **Step 2:** Implement.
- [ ] **Step 3:** Build and run as a coach on the Duo:
  - Select each rower in turn.
  - Tap a PB; `pbHistory` opens full screen.
  - Change the filter so the selected rower is filtered out; the pane falls back to the first in the filter.
- [ ] **Step 4:** Commit with the message `Wide layouts: Coach Rowers split and rower card grid`.

---

### Task 6: Coach Workouts, results beside the notepad, and the notebook as a list

**Files:**
- Modify: `Rowing Pals/App/CoachRootView.swift`: wrap the Workouts tab in `AdaptiveSplit(kind: .coachWorkouts, listWidth: Tokens.Wide.listPaneWidth)`.
- Modify: `Rowing Pals/Features/Coaching/CoachWorkoutsView.swift`: `.defaultDetail` set to the first workout's `.workoutResults`.
- Modify: `Rowing Pals/Features/Coaching/WorkoutResultsView.swift`:
  - When wide, measure the pane.
  - At or above `Tokens.Wide.notepadBesideResultsMin`, show the results table at full width (no horizontal `ScrollView`) beside `NotepadView(workoutId:)`. Both are in the Coaching feature.
  - Below that width, keep today's layout.
- Modify: `Rowing Pals/Features/Coaching/Notebook/NotebookView.swift`: when wide, show the pages as a list on the left (`Tokens.Wide.narrowPaneWidth`) and the chosen page's table on the right at full width, instead of the pager and dots.
- Test: `notebookWide` and `workoutResultsWide` stack cases.

- [ ] **Step 1:** Add the stack cases.
- [ ] **Step 2:** Implement.
- [ ] **Step 3:** Build and run on the Duo. Check results with the notepad beside them, the notebook list, and Edit workout opening full screen and capped.
- [ ] **Step 4:** Commit with the message `Wide layouts: Workouts, results with notepad, notebook list`.

---

### Task 7: Coach calendar month that fills the screen, with named sessions in each day

**Files:**
- Create: `Rowing Pals/Core/Services/DayChipRules.swift` and `Rowing Pals/Core/Models/DayChip.swift`
- Create: `Rowing Pals/Features/Calendar/MonthFillGridView.swift` and `Rowing Pals/Features/Calendar/CoachCalendarWideView.swift`
- Modify: `Rowing Pals/Features/Calendar/CoachCalendarView.swift`: `CoachCalendarWideView(viewModel:)` when wide. The sections it reuses (day cards, announcements, challenges, availability card, races list) move into their own small structs where they are inline.
- Modify: `Rowing Pals/Features/Calendar/CoachCalendarViewModel.swift`: add `func chips(on day: Date) -> [DayChip]`.
- Test: `Rowing PalsTests/DayChipTests.swift`

**Interfaces:**
- Produces:
  - `struct DayChip: Equatable { enum Kind { case practice, workout, water, event }; let kind: Kind; let text: String }`
  - Chip text:
    - Practice: its existing title and "HH:mm", for example "Ergs 06:30".
    - Workout: its short title, for example "3×2k".
    - Water: "Water HH:mm".
    - Event: the event name, with the flag icon drawn by the view.
  - Order: events first, then by start time.
  - `enum DayChipRules { static func visible(_ chips: [DayChip], fitting max: Int) -> (shown: [DayChip], more: Int) }`. When the chips overflow, it shows `max - 1` chips plus a "+N" count.
  - `MonthFillGridView(viewModel:)`:
    - A 7-column grid whose rows divide the available height (`GeometryReader` over the card), with a weekday header row.
    - Each cell shows the day number as in `MonthGridView`: today ringed, the selected day filled in brand blue.
    - Below the number come `DayChipRules.visible(chips, fitting:)` and the "+N" line. `fitting` is the cell height minus the number row, divided by the chip line height.
    - Tapping a cell sets `viewModel.selectedDay`.
  - `CoachCalendarWideView`:
    - The month heading has ‹ Today › controls.
    - Left: `MonthFillGridView`, which fills the space.
    - Right column (`Tokens.Wide.sidePaneWidth`), scrolling: the selected day's heading and + Add, then the day cards, announcements, challenges, next week's availability and races coming up.

- [ ] **Step 1: Write the failing tests**

```swift
struct DayChipTests {
    let c = { (t: String) in DayChip(kind: .practice, text: t) }
    @Test func fitsAllWhenRoom() {
        let r = DayChipRules.visible([c("A"), c("B")], fitting: 3)
        #expect(r.shown.count == 2 && r.more == 0)
    }
    @Test func overflowShowsPlusCount() {
        let r = DayChipRules.visible((1...6).map { c("\($0)") }, fitting: 3)
        #expect(r.shown.map(\.text) == ["1", "2"] && r.more == 4)
    }
    @Test func zeroRoomShowsOnlyCount() {
        let r = DayChipRules.visible([c("A")], fitting: 0)
        #expect(r.shown.isEmpty && r.more == 1)
    }
}
```

  Also add `chipsOrderEventsFirstThenByTime`: build `CoachCalendarViewModel` fixture data for one day with a practice at 06:30, a water session at 16:00 and an event, then assert the text order `["Fours Head", "Ergs 06:30", "Water 16:00"]`. Follow the fixture style in `CalendarRulesTests`.

- [ ] **Step 2:** Run them; they should fail.
- [ ] **Step 3:** Implement the rules, `chips(on:)`, the grid and the wide view.
- [ ] **Step 4:** Run the tests; they should pass. Build and run on the Duo:
  - Days show chips.
  - Tapping a day fills the right column.
  - Month arrows work.
  - Fold; the compact `MonthGridView` page is as it was.
- [ ] **Step 5:** Commit with the message `Wide layouts: coach calendar month fills the screen, named sessions per day`.

---

### Task 8: Crew rules: 2k on seats, averages, and drop rules

**Files:**
- Create: `Rowing Pals/Core/Services/CrewRules.swift`
- Modify: `Rowing Pals/Features/Coaching/Boats/CrewBoatViewModel.swift`:
  - `rosterInfo` (line 74, filled at line 181) also keeps `predictionSeconds: Double?`.
  - Add:
    - `var seatTimes: [Int: String]`: the seat number mapped to the formatted predicted 2k, for seated rowers with a prediction.
    - `var crewAverages: CrewRules.Averages`
    - `func place(_ person: UUID, at seat: Int)`: same swap semantics as `choose`, without needing `selectedSeat`.
    - `func remove(_ person: UUID)`
    - `func canDrop(_ person: UUID) -> Bool`: false for "Can't make it", and false for a rower in another boat (`otherBoats`). Cross-boat moves go through `BoatsWorkspace` in Task 9.
    - `private(set) var isDirty: Bool`: set by any seat, name, type, rigging, colour or keep-saved change, and cleared by a successful `save()`.
    - `var saver: (BoatService.BoatDraft) async throws -> Void`: a seam that defaults to the current switch on `mode`, so tests can inject failures.
- Modify: `Rowing Pals/DesignSystem/SidewaysBoatDrawing.swift`:
  - Add `var times: [Int: String] = [:]`, drawn under each name in `Tokens.Accent.records` with `.monospacedDigit()`.
  - Add `var seatSpacing: CGFloat?`, which overrides `style.seatSpacing` and `coxStep`.
  - `Layout.init(type:style:spacing:)` gains `spacing: CGFloat? = nil`. The height grows by the new `Tokens.Boat.sidewaysTimeRow` (14) when times are shown.
- Modify: `Rowing Pals/Features/Coaching/Boats/CrewBoatView.swift` (the phone layout):
  - Pass `times: viewModel.seatTimes`.
  - Seat buttons become `.draggable` (the seat number) and `.dropDestination`, which calls `swap`.
  - Candidate rows are `.draggable` (the person id) and drop onto a seat via `place`, only when `canDrop`.
  - Tapping stays exactly as is.
- Test: `Rowing PalsTests/CrewRulesTests.swift`

**Interfaces:**
- Produces:
  - `enum CrewRules`:
    - `struct Averages: Equatable { let crew: String; let bow: String; let stroke: String }`: "m:ss", or "—".
    - `static func averages(seats: [Int: UUID], predictions: [UUID: Double], setup: BoatSetup) -> Averages`: the side of each seat comes from `BoatRules.side(ofSeat:setup:)`. The cox seat is excluded, and rowers with no prediction are skipped.
    - `static func fittedSpacing(width: CGFloat, type: BoatType) -> CGFloat`: the spacing that makes `SidewaysBoatDrawing.Layout(type:style: .crewing, spacing:)` fill `width`, clamped to `Tokens.Boat.crewSeatSpacing ... Tokens.Wide.crewSeatSpacingMax`.
    - `static func unseatedOrder(_ people: [ClubMember], predictions: [UUID: Double]) -> [ClubMember]`: fastest first, no prediction last, ties by name.

- [ ] **Step 1: Write the failing tests:**
  - `averagesSplitBySide`: a stroke-rigged 4+ with seat predictions 400, 410, 420 and 430 s. Assert the crew value is "6:55" (the mean of 415 s), and that bow and stroke are the means of the seats `BoatRules` puts on each side, computed in the test from `BoatRules.side`.
  - `noPredictionIsSkipped`: three seated rowers, one without a prediction. The crew value is the mean of the other two.
  - `emptyCrewShowsDash`: `averages(seats: [:], predictions: [:], setup: BoatSetup(type: .eight, rigging: .stroke, sides: nil)) == .init(crew: "—", bow: "—", stroke: "—")`.
  - `eightFillsInnerScreenWithinCap`: `s = fittedSpacing(width: 926, type: .eight)` gives `s > Tokens.Boat.crewSeatSpacing`, `s <= Tokens.Wide.crewSeatSpacingMax`, and `abs(Layout(type: .eight, style: .crewing, spacing: s).width - 926) < 1`.
  - `pairIsCappedNotStretched`: `fittedSpacing(width: 926, type: .pair) == Tokens.Wide.crewSeatSpacingMax`.
  - `unseatedSortsFastestFirstNoPredictionLast`: three members.
  - View-model tests:
    - `placeSwapsWithOccupant`
    - `removeEmptiesSeat`
    - `isDirtyAfterPlaceClearedAfterSave`: uses the `saver` seam.
    - `cantMakeItCannotDrop`
- [ ] **Step 2:** Run them; they should fail.
- [ ] **Step 3:** Implement `CrewRules`, the view-model additions, the drawing parameters, and phone drag-and-drop.
- [ ] **Step 4:** Run `CrewRulesTests`, `BoatRulesTests` and `BoatSnapshotTests`; they should pass. Re-record the snapshot references **only** for the added 2k line, and say so in the commit. Build. Run on the iPhone 17 Pro simulator: the 2k shows under the names, dragging onto a seat works, and tapping is unchanged.
- [ ] **Step 5:** Commit with the message `Boats: 2k on every seat, crew averages, drag to seat (decision 118)`.

---

### Task 9: The Boats workspace: multi-boat drafts, moves across a session, and one Save

**Files:**
- Create: `Rowing Pals/Features/Coaching/Boats/BoatsWorkspace.swift` and `Rowing Pals/Features/Coaching/Boats/BoatKey.swift`
- Modify: `Rowing Pals/Features/Coaching/Boats/CoachBoatsViewModel.swift`: load the roster predictions as `CrewBoatViewModel.load()` does, and add `func tileStatus(_ boat: SessionBoat) -> String`, for example "Full · avg 2k 6:40" or "2 seats empty".
- Modify: `Rowing Pals/App/CoachRootView.swift`: own `@State private var boatsWorkspace = BoatsWorkspace()` and inject it with `.environment(boatsWorkspace)`.
- Test: `Rowing PalsTests/BoatsWorkspaceTests.swift`

**Interfaces:**
- Consumes: `CrewBoatViewModel.place`, `remove`, `canDrop`, `isDirty` and `saver` (Task 8).
- Produces:
  - `enum BoatKey: Hashable { case session(session: UUID, boat: UUID); case saved(UUID); var mode: CrewBoatViewModel.Mode }`
  - `@Observable final class BoatsWorkspace`:
    - `var selected: BoatKey?`
    - `private(set) var editors: [BoatKey: CrewBoatViewModel]`: created and loaded on first use, then kept.
    - `func editor(for key: BoatKey) -> CrewBoatViewModel`
    - `var dirtyKeys: Set<BoatKey>`: derived from the editors' `isDirty`.
    - `enum SelectOutcome { case switched, needsConfirm }` and `func select(_ key: BoatKey) -> SelectOutcome`, which returns `.needsConfirm` when `dirtyKeys` is not empty and `key != selected`.
    - `func move(_ person: UUID, from: BoatKey?, to: BoatKey, seat: Int) -> Bool`:
      - Allowed when `from == nil` (Not seated), `from == to`, or both are `.session` with the same session id.
      - Refused when the target editor's `canDrop` rejects the person, unless the person is coming from a boat in the same session.
      - It updates both editors and swaps with the occupant into the source seat.
    - `func saveAll() async -> [BoatKey: String]`: saves each dirty editor, returns the errors by key, and keeps failed editors dirty.
    - `func discardAll()`: reloads the dirty editors.
    - `func fallbackSelection(today: [WaterSession], boats: [UUID: [SessionBoat]], saved: [SavedBoat]) -> BoatKey?`: the first boat of today's first session, then the first saved boat, then nil. It is also used when `selected` refers to a deleted boat.

- [ ] **Step 1: Write the failing tests:**
  - `moveWithinBoat`
  - `moveAcrossSameSessionUpdatesBothAndMarksBothDirty`
  - `moveSavedToSessionIsRefused`
  - `moveAcrossDifferentSessionsIsRefused`
  - `cantMakeItIsRefused`
  - `selectWithDirtyNeedsConfirm`
  - `discardClearsDirty`
  - `saveAllKeepsFailedDirty`: one editor's `saver` throws.
  - `draftSurvivesLayoutChange`: the same workspace instance after the layout value flips has the same editor objects and seats.
  - `deletedSelectedBoatFallsBack`
- [ ] **Step 2:** Run them; they should fail.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run them; they should pass. Commit with the message `Boats: workspace with multi-boat drafts and one Save`.

---

### Task 10: The Boats wide screen: the boat across the top, three columns below

**Files:**
- Create in `Rowing Pals/Features/Coaching/Boats/`:
  - `CoachBoatsWideView.swift`: the container. It is a `VStack`: `BoatBand` on top, then an `HStack` of the three columns filling the rest.
  - `BoatBand.swift`:
    - The selected boat's name at the left.
    - The crew drawing at `CrewRules.fittedSpacing(width: measured, type:)`, with `times:`.
    - Seat drop targets, with tap-to-select-seat as today.
  - `BoatsListColumn.swift` (`Tokens.Wide.boatsListWidth`): sessions and saved boats as tiles with `tileStatus`, and + New. Tapping goes through `workspace.select` and shows the confirm dialog on `.needsConfirm`.
  - `BoatDetailColumn.swift`:
    - The name field, **Save** (`saveAll`) and **Delete**.
    - The **Boat** card (type, rigging, colour, as in `CrewBoatView`).
    - The **Crew** card (`crewAverages`).
    - **Same session** (only for a session boat): the other boats drawn with `SidewaysBoatDrawing` `.names` style, each tappable to select and a drop target.
    - Keep in Saved boats.
  - `UnseatedColumn.swift` (`Tokens.Wide.unseatedWidth`):
    - `CrewRules.unseatedOrder`. Each row shows name, category, side, answer and predicted 2k, and is draggable.
    - Then "Can't make it" rowers, faded and not draggable.
- Modify: `Rowing Pals/Features/Coaching/Boats/CoachBoatsView.swift`: `CoachBoatsWideView` when wide.
- Modify: `Rowing Pals/App/CoachRootView.swift`: switching away from the Boats tab while `boatsWorkspace.dirtyKeys` is not empty shows the same dialog.
- Test: a `coachBoatsWide` stack case.

Copy:
- The dialog title is "Save changes?" and its buttons are "Save", "Discard" and "Cancel".
- The message is "You’ve changed 1 boat and haven’t saved." for one boat, and "You’ve changed N boats and haven’t saved." for several.

- [ ] **Step 1:** Add the stack case.
- [ ] **Step 2:** Implement.
- [ ] **Step 3:** Build and run as a coach on the Duo with a water session holding two boats:
  - The eight fills the band without scrolling, with a 2k under each name.
  - Drag from Not seated onto a seat.
  - Swap two seats.
  - Drag between the two session boats.
  - Try a saved boat; the move is refused.
  - Switch boats unsaved; the dialog appears.
  - Save; both boats are stored and show as Not sent.
  - Fold mid-edit and unfold; the draft is kept.
- [ ] **Step 4:** Commit with the message `Boats: wide screen with the boat across the top`.

---

### Task 11: Rankings wide: the tests beside the board, "You #N", and the extra columns

**Files:**
- Modify: `Rowing Pals/Features/Rankings/TestLeaderboardViewModel.swift`: `Row` gains `let rateValue: String`, the stroke rate from the result's segment (rate is stored on segments), or "—" when it is absent or the result is ENTERED. Extend the select to fetch it.
- Create: `Rowing Pals/Core/Services/ViewerRankRules.swift`: `enum ViewerRankRules { static func viewerRank(rows: [(userId: UUID, rank: Int)], viewer: UUID) -> Int? }`.
- Modify: `Rowing Pals/Features/Rankings/TestsViewModel.swift`: `private(set) var viewerRanks: [String: Int]` keyed by test key, loaded from the same queries the boards run under the current filters, and `private(set) var viewerBests: [String: String]`.
- Create: `Rowing Pals/Features/Rankings/TestsWideView.swift`:
  - Left (`Tokens.Wide.rankingsListWidth`): the pill, then tiles in `Tokens.Wide.testTileColumns` columns, each with "You #N" or "—" in the records colour, then "Your bests".
  - Right: `TestLeaderboardTable(test:)`.
- Create: `Rowing Pals/Features/Rankings/TestLeaderboardTable.swift`:
  - Columns: # · Rower · Time · Split · Rate · Date, all `.monospacedDigit()`.
  - The #1 row in `Accent.rank`, the viewer's row on `Accent.brandSoft`, and ENTERED marked as today.
- Modify: `Rowing Pals/Features/Rankings/RankingsView.swift` and `TestsView.swift`: when wide, show `TestsWideView`. The selected tile is `@State` in `RankingsView` rather than the `fullScreenCover`.
- Modify: `Rowing Pals/Features/Rankings/MetresLeaderboardView.swift`: when wide, filters and the viewer's pinned total on the left (`rankingsListWidth`) and the board on the right, with extra columns chosen from data the board already loads. Name them in the commit message.
- Test: `Rowing PalsTests/ViewerRankTests.swift` (`rankFound`, `notOnBoardIsNil`) and a `rankingsWide` stack case.

- [ ] **Step 1:** Write the failing tests, then run them; they should fail.
- [ ] **Step 2:** Implement.
- [ ] **Step 3:** Run the tests; they should pass. Build and run on the Duo: tapping each tile changes the board, the filters change the "You #N" values, and Volume shows the two panes.
- [ ] **Step 4:** Commit with the message `Wide layouts: Rankings tests beside the board, You #N, split, rate and date`.

---

### Task 12: Profile wide and the rower calendar split

**Files:**
- Create: `Rowing Pals/Features/Profile/ProfileWideLayout.swift`:
  - Left (`Tokens.Wide.profileLeftWidth`): the overview, the stats tiles 2×2, and the weekly volume chart filling the rest.
  - Right: the pill, then bests in `profileBestsColumns`, then recent posts in `profilePostsColumns` filling the height. The pill's Posts option shows all posts in that grid.
- Modify: `Rowing Pals/Features/Profile/ProfileView.swift`: the wide layout when wide, for both the user's own profile and someone else's.
- Modify: `Rowing Pals/App/RootView.swift`: wrap the Calendar tab in `AdaptiveSplit(kind: .rowerCalendar, listWidth: Tokens.Wide.listPaneWidth)`.
- Modify: `Rowing Pals/Features/Calendar/RowerCalendarView.swift`: `.defaultDetail` set to the next upcoming practice, else the next event.
- Test: `profileWide` and `rowerCalendarWide` stack cases.

- [ ] **Step 1:** Add the stack cases.
- [ ] **Step 2:** Implement.
- [ ] **Step 3:** Build and run on the Duo as a rower: check the Profile, and tap a practice; it opens on the right with the answer control working.
- [ ] **Step 4:** Commit with the message `Wide layouts: Profile and rower calendar`.

---

### Task 13: Check on the Duo, update the docs and write the phone checklist

**Files:**
- Modify: `docs/design/v2-decisions.md`: add a row for decision **118**, iPhone Duo wide layouts, quoting the user's words from the spec's Intent section and summarising the Global Constraints.
- Modify: `CLAUDE.md`:
  - Add a Design system bullet: at 700 pt or more, `LayoutWidth`, `AdaptiveSplit` and `Tokens.Wide`, with a `…WideView` beside the phone view.
  - Update Current focus with this branch.
- Create: `docs/testing/iphone-duo-wide-layouts.md`: a click-by-click checklist for every screen, closed, half-open and flat, including the Review Focus cases. List every addition beyond the canvas: the 2k on seats, crew averages, same-session boats, drag to seat, calendar chips, "You #N", the leaderboard columns and the two-column Settings.
- Modify: `scripts/build-open-tests.py`, if it lists checklists by name.

- [ ] **Step 1:** Run the whole unit suite; all tests should pass, `ScreenStackDepthTests` included.
- [ ] **Step 2:** On the iPhone Duo simulator, for each tab (rower and coach), take screenshots with `set_posture` flat, half-open and closed. Compare each with the v2 mockup and the spec, and write down every difference.
- [ ] **Step 3:** On the iPhone 17 Pro simulator, screenshot each tab and confirm the phone layout is unchanged apart from the 2k on seats.
- [ ] **Step 4:** Write the docs and the checklist.
- [ ] **Step 5:** Commit with the message `Docs: decision 118, iPhone Duo checklist`.
