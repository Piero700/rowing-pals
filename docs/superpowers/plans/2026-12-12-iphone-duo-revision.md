# iPhone Duo revision: side by side, no extras, tab bar on the right

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Apply the user's 2026-12-12 revision. Keep the side-by-side wide layouts, bigger calendar and boats, and the 2k on seats. Remove every extra feature. Stand the tab bar vertically in the unused right-hand strip when unfolded.

**Spec:** `docs/superpowers/specs/2026-12-11-iphone-duo-wide-layouts-design.md`. The section **"Revision, 2026-12-12"** at its end wins over everything above it.

**Base:** branch `t50-iphone-duo-wide` at `ea0f288`. The pre-branch state of any file is `git show cdb1ab8:<path>`; "back to the phone's behaviour" means that version.

## Global Constraints
- CLAUDE.md hard rules: tokens only (`Tokens.Wide.*` for wide values); `.monospacedDigit()` on numerals; no gradients; no force-unwraps; one type per file; small View structs (`ScreenStackDepthTests`, 700 KB). Features import only Core and DesignSystem; Core imports neither; never edit `project.pbxproj`; UK English.
- **Folded (compact) = `cdb1ab8` behaviour exactly, apart from the 2k under each seat name.** Check by diffing the compact path against `cdb1ab8`.
- The wide layout follows `LayoutWidth` (≥ `Tokens.Wide.breakpoint`, 700 pt). Never `UIScreen`, idiom or orientation.
- Selection survives fold and unfold. Swipe-back on pushed screens stays.
- **Liquid Glass tab bar stays:** glass with a darkened edge and a specular rim, hides on scroll, has a Reduce Transparency fallback.
- Nothing truncated with an ellipsis, nothing stretched hollow, no black gaps. These are the anti-goals.
- Remove the tests, tokens, files and seams that belong only to removed features. Leave no dead code.

---

### Task R1: Tab bar in the right-hand strip when wide
**Files:**
- `DesignSystem/FloatingTabBar.swift`
- A new `DesignSystem/FloatingTabRail.swift`, if a separate vertical view is cleaner
- `App/RootView.swift`, `App/CoachRootView.swift`
- `DesignSystem/Tokens.swift` (rail tokens; drop `tabBarMaxWidth` if unused)
- Every place that pads for the bar with `Tokens.Spacing.tabScrollBottom` when wide
- Tests: a `ScreenStackDepthTests` case for the rail

- [ ] On the Duo inner screen, measure the right-hand strip: the window's trailing safe-area inset, about 84 pt. Use it for the rail's width and position.
- [ ] **When wide:** the tabs stack top to bottom in one glass pill standing in that strip, vertically centred. The Log / + circle sits below the tabs, same glass. Reselect-to-top, the selected glass thumb (sliding vertically) and hide-on-scroll (the pill slides out to the right, Log stays) all behave as on the phone.
- [ ] **Compact:** the bottom bar exactly as `cdb1ab8`.
- [ ] **When wide:** content stops reserving `tabScrollBottom` at the bottom, so panes run to the bottom edge. Nothing in any pane sits under the rail.
- [ ] Remove the 420 pt bar cap.
- [ ] Screenshot every tab, rower and coach, flat and folded. **Done when:** every tab works from the rail and nothing hides behind it.

### Task R2: Boats back to the phone's page, side by side and bigger, 2k kept
**Files:**
- `Features/Coaching/Boats/*`
- `App/CoachRootView.swift` (the Boats bits)
- `DesignSystem/BoatTile.swift`, `DesignSystem/SidewaysBoatDrawing.swift`, `DesignSystem/SidewaysBoatStrip.swift`
- `App/SplitKind.swift`, `App/RouteDestination.swift` (a boats split)
- Tests

- [ ] Restore every Boats file and `BoatTile` to `cdb1ab8`. Keep only the 2k under each seat name, in the seat card, on both layouts. That piece is `CrewRules.seatTimes` (with its tests) and `SidewaysBoatDrawing(times:)`.
- [ ] Delete what this branch added for the extras:
  - The band, workspace, drafts and save:
    - `BoatsWorkspace`, `BoatKey`
    - `BoatBand`, `BoatBandDrawing`
    - `BoatDetailColumn`, `BoatDetailForm`, `BoatSetupCard`
    - `BoatsListColumn`, `BoatsSaveErrors`
    - `CoachBoatsWideView`
  - Crew extras: `CrewAveragesCard`, `CrewDragItem`, `NotSeatedRowView`, `UnseatedColumn`
  - Same-session boats: `SameSessionBoat`, `SameSessionCard`
  - Phone-page draft handling: `SaveChangesAlert`, `CrewBoatRoute`, `CrewBoatLoading`
  - Their tests, the Boats parts of `CoachRootView`, and the avg 2k on tiles.
- [ ] Extracted pieces (`CrewSeatButton`, `CrewFlipButton`, `BoatColourChoices`, `BoatListTile`): keep one only if the restored phone page uses it unchanged; otherwise return to `cdb1ab8`.
- [ ] **Wide Boats:**
  - `AdaptiveSplit`: the phone's boats list on the left; on the right, the phone's boat page (`CrewBoatView`, saving exactly as today) for the selected boat.
  - The drawing is bigger: seat spacing fitted to the pane width (`CrewRules.fittedSpacing`, capped by a token). An eight fits with no sideways scroll where it can; otherwise it scrolls sideways as on the phone.
  - Default selection: today's first session boat, else the first saved boat.
- [ ] Screenshot an 8+ and a 2− wide and folded.

### Task R3: Calendar and Rankings without the extras
**Files:**
- Calendar: `Core/Models/DayChip.swift`, `Core/Services/DayChipRules.swift`, `Features/Calendar/DayChipView.swift`, `MonthFillDayCell.swift`, `MonthFillGridView.swift`, `CoachCalendarWideView.swift`
- Rankings: `Core/Services/ViewerRankRules.swift`, `Features/Rankings/*`
- Tests: `DayChipTests`, `ViewerRankTests`, `RankingsWideSnapshotTests`

- [ ] **Calendar:**
  - Delete the chips (`DayChip`, `DayChipRules`, `DayChipView`, `DayChipTests`).
  - The bigger month grid's cells show the phone calendar's own day markers (whatever `CoachCalendarView` at `cdb1ab8` draws for a day), sized up.
  - The day's detail stays beside the grid.
  - Add the week-start `.guidance()` note the compact calendar has.
- [ ] **Rankings:**
  - Remove "You #N": `ViewerRankRules` and its tests, the viewer rank loading in `TestsViewModel`, and the rank on `TestWideTile`.
  - Remove the Split / Rate / Date columns (and the `rate` added to the query and `Row`) and Volume's Level / Streak / Behind.
  - The wide boards show exactly the phone board's columns and rows, laid out at the pane's width.
  - Tests list | board stays side by side.
  - Restore `TestLeaderboardViewModel` to `cdb1ab8` where it only served the removed extras.
  - The Volume filter pill wraps rather than truncating in the narrow column.
- [ ] **Challenges when wide:** the phone's cards in two columns (`Tokens.Wide.challengeColumns`), not one stretched column.

### Task R4: Profile, Feed and the remaining layout fixes
**Files:**
- `Features/Profile/*`, `Features/Feed/*`
- `App/AdaptiveSplit.swift`
- `Features/Settings/SettingsView.swift`, `SettingsStackedRow.swift`
- `Features/Coaching/CoachTabHeader.swift`
- Seams

- [ ] **Profile:**
  - Remove the More pill.
  - The wide Profile shows the phone's content in the phone's order across its two columns (identity and stats left; bests, posts and the overview sections such as predictions and consistency right), nothing added, nothing stretched hollow.
- [ ] **Feed:**
  - Keep the split.
  - The list shows the phone's feed card at a width where nothing truncates (raise `feedListWidth` to what the card needs, measured).
  - Mark the open post with `Tokens.Wide.selectedEdge`.
  - Fix the open post overflowing into the status bar and right strip: `PostDetailWideLayout` photo column `Color.clear.overlay { image.fill }.clipped()`, explicit column shares.
- [ ] **AdaptiveSplit:** `Tokens.Base.ground` behind the panes and inside the empty detail pane. The empty pane uses the app's empty-state style with text per split kind.
- [ ] **Settings two columns:** each column `.frame(maxWidth: .infinity, alignment: .topLeading)`; `SettingsStackedRow` title and subtitle `.fixedSize(horizontal: false, vertical: true)`.
- [ ] **`CoachTabHeader`:** `.lineLimit(1)` on the wide path only; compact as `cdb1ab8`.
- [ ] **Release seams:** `#if DEBUG` around the test-only seams that remain (`SettingsView.layoutWidthOverride`, `CoachCalendarViewModel.show(...)`, `CoachRowerView.init(viewModel:)`, any left from R2/R3).

### Task R5: Docs and the phone checklist
**Files:**
- `docs/design/v2-decisions.md`: rewrite decision 118's row to the revision, quoting the user's 2026-12-12 words.
- `CLAUDE.md`: the Design system bullet and Current focus.
- `docs/testing/iphone-duo-wide-layouts.md`: rewrite for what is now built.
  - Click-by-click, closed / half-open / flat.
  - Tab rail checks.
  - Mark only true additions.
  - List the deviations.

- [ ] Commit `Docs: decision 118 revised, iPhone Duo checklist`.
