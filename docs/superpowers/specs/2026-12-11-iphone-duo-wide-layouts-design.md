# iPhone Duo: wide layouts (decision 118)

Date: 2026-12-11 · Branch: to be cut from `t49-erg-photos-turns` · Mockups: `.superpowers/brainstorm/54795-1797018824/content/duo-layouts-v2.html` (the approved version)

## Intent

The user's request, 2026-12-11: "can you optimise the app for iphone duo? It has to take full advantage of the big screen and Im thinking things like calendar are slightly bigger, you can see the boats easier and they are bigger etc". After seeing the mockups they added: "Try and make use of space as much as you can, fill out all the gaps", and they kept every extra marked NEW.

When the iPhone Duo is unfolded, its inner screen is about 950 × 670 pt. Today the app shows the phone layout stretched across that width: cards about 900 pt wide, a tab bar about 780 pt wide, a month grid with 125 × 40 pt cells, and a photo hero cropped very wide. The goal is that unfolding the phone is worth it. Screens go side by side, with no dead space, and the boats and calendar get bigger and easier to read.

## Goals

- Every tab screen, for rowers and for coaches, uses the width: a list and its detail side by side, or a third column, with panes filling the height above the tab bar.
- Boats are drawn bigger. An eight fits with no sideways scrolling, and every seat shows its rower's 2k.
- The calendar's month grid fills the screen, and each day shows its sessions by name.
- The app reacts live to folding and unfolding, and to half-open postures, and keeps the user's place.

## Non-goals

- No change to the folded (outer screen) layout, apart from the 2k on seats (see Open questions). It is otherwise today's phone layout, exactly.
- No new backend tables or migrations unless the builder finds a value the app truly doesn't have (see "Data for the extras").
- No iPad-specific design. iPad gets the same wide layouts because it is also wide. That comes free, but is not the target.
- No `NavigationSplitView` sidebar. The floating glass tab bar stays as the app's navigation (Liquid Glass is a permanent requirement).

## Anti-goals: these would make it a failure even if it "works"

- A phone screen stretched wide, or a pane that stops halfway down with empty space below.
- The folded layout changing or breaking.
- Hard-coded widths, breakpoints or colours in views. Every value comes from a token.
- Losing swipe-back from the left edge (decision 61) on anything that is still pushed full-screen.
- Losing state on fold or unfold. The selected boat, day, rower or post stays selected.

## Approaches considered

| Approach | What it is | Trade-off |
|---|---|---|
| A. Scale up | The same single column with bigger tokens on wide screens | Least work, but leaves most of the screen unused. **Rejected by the user.** |
| **B. Side by side (chosen)** | List and detail panes, or three columns, on wide screens; scaled-up drawing where it helps (boats, calendar) | More work, but makes the big screen worth unfolding. **Chosen by the user, 2026-12-11.** |
| Native `NavigationSplitView` / sidebar-adaptable `TabView` | Apple's container for list and detail | The app deliberately hand-builds its tabs (RootView.swift: tabs live in a `ZStack` to keep state), and the design needs a floating glass pill, not a sidebar. It would also fight `RouteHost`. **My call: not used.** |

## Design

### 1. How "wide" is decided (shared)

- **Wide** means the window is at least `Tokens.Wide.breakpoint` points across. My call is **700 pt**: wider than any phone in portrait, narrower than the Duo's inner screen. It is measured by the shell (`onGeometryChange` on the root container), not by device type. There is no `UIScreen`, idiom or orientation check, so the app-resizability rules hold. Size classes are not used because a landscape phone can report a regular width at less than 700 pt.
- The shell puts a `LayoutWidth` value (`.compact` / `.wide`) in the environment. Views read it and pick the phone layout or the wide one.
- Each wide screen is a separate small `View` struct beside the phone one (for example `CoachBoatsWideView`), sharing the same view model. This keeps the phone screens untouched and keeps each body small, which matters because `ScreenStackDepthTests` fails any screen past 700 KB of stack.
- Moving between the two layouts keeps the selection, because the selection lives in the view model or the tab, not in the layout view.

### 2. Shell and tab bar

- The floating glass tab bar is capped at `Tokens.Wide.tabBarMaxWidth` (about 420 pt including the Log/+ circle) and centred. It still floats, still shrinks on scroll down and expands on scroll up, and content still scrolls under it.
- Panes reserve the existing `tabScrollBottom` space so nothing hides behind the bar.
- **Selection versus push:** on wide screens, tapping an item in a list pane selects it into the detail pane instead of calling `navigate`. Anything deeper (for example Results › from a day card, or a PB's history) still goes through `navigate` and `RouteHost` full-screen, so swipe-back still applies there. Pushed full-screen screens that are forms use the capped single column (section 9).
- A wide pane's own scrolling is independent: each pane is its own `ScrollView`.

### 3. Coach → Boats (the boat across the top, three columns below)

The user approved this layout on 2026-12-11. It replaces the three side-by-side columns in mockup v2, because an eight at a bigger scale (about 9 × 84 pt = 770 pt at today's spacing) can't fit in a middle column.

- **Top band (full width):** the selected boat's crew drawing across the whole screen, with no sideways scrolling.
  - The seat spacing is worked out to fit: about (pane width − ends) / positions, capped at `Tokens.Wide.crewSeatSpacingMax`. On the 950 pt inner screen an eight comes out about 1.2 × today's spacing, and smaller boats are capped and centred.
  - Seat tap targets, names, 2ks and fonts scale with the spacing.
  - The boat's name sits at the left of the band.
- **Below, three columns that fill the rest of the height:**
- **Left (about 190 pt):** today's and upcoming water sessions with their boats, then Saved boats and + New. Each boat tile shows its state ("Full · avg 2k 6:40", "2 seats empty"). Tapping one selects it.
- **Middle (fills):** the rest of the selected boat's page:
  - The name field, **Save** and **Delete**, then the cards below.
  - **Under each name, the rower's predicted 2k** in the records colour. It is the same value the crew picker already shows as "2k pred." (`CrewBoatViewModel` roster prediction). An empty seat or a rower with no prediction shows nothing. The 2k also appears on the phone layout's crew drawing, because the user asked for "the 2k times on the seats" without limiting it to the Duo. **My call. See open question 1.**
  - Below the drawing, two cards side by side:
    - **Boat:** type, rigging and colour, the same controls as `CrewBoatView` today.
    - **Crew (new):** the average predicted 2k for the whole crew, for bow side and for stroke side, counting only seated rowers with a prediction.
  - **Same session (new):** the other boats in the same water session, drawn small. Each is tappable to select it and accepts drops. It shows only when the boat belongs to a session.
  - The "Keep in Saved boats" switch.
- **Right (about 170 pt):** **Not seated**, sorted by predicted 2k (fastest first, no prediction last). Each row shows name, category, side and practice answer, and "Can't make it" rowers are listed below, faded. This is the existing candidate list, moved.
- **Drag to seat (new):** a rower can be dragged from Not seated, or from one seat, onto any seat in the selected boat or a same-session boat. Dropping on an occupied seat swaps the two rowers. The existing tap-a-seat-then-a-rower flow stays and is the accessible path. Drag works on the phone layout too, within the one boat shown.
  - **My calls (confirmed by the user):**
    - Rowers marked "Can't make it" can't be dropped onto a seat. The tap list already blocks them.
    - Moves and swaps between boats only work between boats of the same water session.
    - Saved boats are separate: nothing is dragged between a saved boat and a session boat.
- **Saving (approved by the user, 2026-12-11):** this works as it does today.
  - Taps and drags only change a draft.
  - One **Save** stores every boat the coach changed, together. Saving a sent boat marks it Not sent, as today.
  - If a save of several boats fails part-way, the error is shown and the unsaved boats keep their drafts.
  - Choosing another boat or leaving the tab with unsaved changes asks "Save changes?" (Save / Discard / Cancel).
  - Folding or unfolding keeps the draft. The draft lives in a shared editor model owned by the Boats tab, not in the layout view.
- With no boat selected, the middle shows the first boat of today's session, or the first saved boat. With no boats at all, it shows the existing empty state.

### 4. Coach → Calendar

- **Left (fills):** the month heading with ‹ Today › controls and a 7-column grid that **stretches to fill the pane height**. Each day cell lists its items by name as small chips: practices ("Ergs 06:30"), workouts ("3×2k"), water sessions ("Water 16:00"), events with the flag ("⚑ Fours Head"). When a day has more than fit, the last chip reads "+2". Today is ringed, and the selected day is filled in brand blue as now. Chip text comes from the view model's existing per-day data.
- **Right (about 255 pt):** the selected day's heading and + Add, the day's cards (the existing `daySection` content), then announcements, challenges, next week's availability and races coming up. These are today's page sections, moved into this column.
- Tapping a day selects it. Tapping a card goes where it goes today (`navigate`).

### 5. Coach → Rowers and Workouts

- **Rowers:**
  - **Left (about 220 pt):** the three summary tiles and the rower cards. Tapping a card selects that rower.
  - **Right:** the selected rower's page (`CoachRowerView` content) laid out as a grid of cards instead of one long scroll. The grid holds the header with prediction, effort chart and this week's figures side by side, then coach marks and bests, and recent posts.
  - With no rower selected, the right pane shows the first rower in the current filter.
- **Workouts:**
  - **Left:** the workout list.
  - **Right:** the selected workout's results table at full width (no sideways scrolling), with the notepad beside it when the pane is wide enough. If not, the Summary / Every piece pill switches between them as today.
  - A notebook entry opens the notebook in the right pane, with the page table wide and the pages as a list instead of a pager.

### 6. Rower → Feed (option B)

- **Left (about 235 pt):** the feed as a slim list, with the Following/Club pill and today's workout, announcement, coach-scores and challenge cards at the top. Post cards are compact: a smaller photo, with time, split and rate.
- **Right:** the selected post, split in two:
  - **The photos column:** tall, with the selfie in the corner, the sideways strip and zoom as today.
  - **The info column:** author and posted time, the total card, the splits or rep table, then the comments, with the comment composer inside this column so it never covers the feed.
- With no post tapped, the right shows the newest post.

### 7. Rower → Rankings

- **Test results:**
  - **Left (about 200 pt):** the Volume / Test results pill, then the test tiles 2 across. **Each tile shows "You #4" (new)**, the rower's rank on that board under the current filters, or "—" if they're not on it. Below the tiles is "Your bests".
  - **Right:** the selected test's leaderboard as a table with columns # · Rower · Time · **Split · Rate · Date (new columns)**. ENTERED bests keep their mark and show "—" for rate. The #1 row keeps the rank colour, and the user's own row is highlighted.
- **Volume:**
  - **Left:** filters and the user's own total.
  - **Right:** the metres leaderboard. The builder picks which per-week figures fit as extra columns, from data the board already loads.

### 8. Rower → Profile and Calendar

- **Profile:**
  - **Left (about 240 pt):** the avatar, name, the stats tiles and the weekly volume chart.
  - **Right:** bests 4 across, then recent posts 5 across, filling the rest. The pill stays to switch to all posts.
- **Rower calendar:**
  - **Left:** this week and next week as a list of days (today's content).
  - **Right:** the tapped practice, water session or race in full (`RowerPracticeView`, `RowerWaterSessionView` or `EventView` content), including the answer control.

### 9. Everything else

- Forms and single-column screens, whether pushed or presented (Settings, Review, editors, Club hub, Notepad when opened on its own), use a column capped at `Tokens.Wide.formMaxWidth` (about 600 pt) and centred. **Settings** puts its grouped sections into two columns.
- Capture, the share card and Wrapped are unchanged. The fixed 360-pt cards are centred and may scale up to fit.
- Grids with fixed column counts (Profile, Tests tiles and others not listed) take a wide column count from a token.

### 10. Folding

- Folded (outer screen): today's layout. Half-open: whichever screen iOS lights. The layout follows the window width it gets, so it is wide on the inner screen and compact on the outer one. Fold changes animate with the system's resize, and the selection persists.

## Data for the extras

| Extra | Source |
|---|---|
| 2k on seats, crew averages, Not-seated sort | Existing roster prediction in `CrewBoatViewModel` (`rosterInfo[...].prediction`). It is held only as formatted text today, so keep the seconds alongside it for averages and sorting. My call |
| "avg 2k" on boat-list tiles | `CoachBoatsViewModel` doesn't load predictions yet. Load them the same way as the crew view. My call |
| Same-session boats | `WaterSessionViewModel` / `CoachBoatsViewModel` already load boats per session |
| Drag to seat | Same save path as tap-to-seat. Cross-boat moves use the existing seat-assignment writes |
| Calendar chips | `CoachCalendarViewModel` practices, workouts, water sessions and events per day |
| "You #N" on test tiles | Rank from the same query each test board runs, under the same filters. The builder may batch it |
| Split and Date columns | Already in `TestLeaderboardViewModel.Row` (`splitValue`, `dateLabel`) |
| Rate column | Not in the row today. It comes from the result's segment rate (rate is stored on segments), or "—" if there is none. My call |

If any value turns out not to exist in the database, the builder stops and says so before adding a migration.

## Constraints

- CLAUDE.md hard rules: tokens only, `.monospacedDigit()` on every numeral, no force-unwraps, no hand-editing `project.pbxproj`, no gradients, swipe-back kept, UK English copy, small `View` structs.
- Features don't import each other. Shared wide pieces such as the split container go in `DesignSystem/`.
- The app-resizability prerequisites were already checked (2026-12-11): there is a launch screen, iPad allows all orientations, and there is no `UIRequiresFullScreen`. Nothing in the code uses `UIScreen.main`, idiom or orientation.

## Verification

- Build and run on the iPhone Duo simulator. Screenshot every changed screen closed, half-open and flat, and compare each with the v2 mockup.
- Check an ordinary iPhone to confirm the phone layout is unchanged apart from the 2k on seats.
- `ScreenStackDepthTests` stays green.
- Unit tests for the new rules: crew averages, the drop and swap rules (within a boat, across same-session boats, Can't-make-it blocked, saved and session boats kept apart), saving several boats at once, the calendar chip list and its "+N", and the "You #N" rank.
- A phone checklist at `docs/testing/iphone-duo-wide-layouts.md`. Also add decision 118 to `docs/design/v2-decisions.md` and update CLAUDE.md's Current focus.

## Left to the builder

- Exact pane widths and token values within the sizes above.
- The chip font size and the "+N" cut-off.
- Which Volume columns to add.
- How the Workouts results and notepad share the pane at the narrowest wide width.
- Drag-and-drop implementation (`draggable` / `dropDestination`) and its haptics.

## Open questions

1. Should the 2k on seats also show on the phone (folded) layout? Assumed **yes**, because the request didn't limit it to the Duo.

## Revision, 2026-12-12 (supersedes the sections above where they differ)

The user, after the build: "move the navigation bar to the un-used space on the right-hand side of the screen. Revert all changes that I did not come up with and keep it simply how it is for a conventional phone but optimised to take advantage of the extra space and screen ratio of the duo please". Asked what to keep, they chose **"Keep side-by-side, drop extras"**: side-by-side panes, bigger calendar and boats, and the 2k on seats stay; every extra feature goes.

**Kept:** `LayoutWidth`, `AdaptiveSplit` list | detail panes (Feed, Rowers, Workouts, Calendars, Rankings tests | board, Profile two columns), Settings and forms in a capped column, the 2k under each seat name (folded too), bigger month grid, bigger boat drawing.

**Removed (back to the phone's behaviour):**
- Boats: the boat band across the top, three-column workspace, `BoatsWorkspace` drafts and the one Save, "Save changes?" prompts, "Not saved" rows, drag to seat, same-session boats, crew averages card, the avg 2k on boat tiles, Not seated column. Wide Boats becomes the boats list on the left and the phone's boat page (`CrewBoatView`, saving as today) on the right, with the boat drawn bigger to fit the pane.
- Calendar: session-name chips in day cells. The bigger month grid shows the phone calendar's own day markers.
- Rankings: "You #N" on test tiles and its rank loading; the extra Split / Rate / Date columns and Volume's Level / Streak / Behind columns. The wide boards show the phone's columns, laid out wider.
- Profile: the "More" pill. The wide Profile shows the phone's own content and order across its two columns (nothing lost, nothing added).
- Feed: no new card type; the list shows the phone's card at a width where nothing truncates.

**Tab bar (new, the user's):** when wide, the floating glass tab bar stands vertically in the unused strip on the right-hand side of the screen (the right safe-area strip), tabs stacked top to bottom with Log / + in its own circle, still Liquid Glass, still hiding on scroll. Content no longer reserves bottom space for the bar when wide; panes run to the bottom edge and stop before the bar on the right. Folded: the bottom bar exactly as today.

**Layout bugs fixed in the same pass** (from the final review): the open post's info column running under the status bar, black gutters and the black empty detail pane, Challenges stretched as one column (cards in two columns when wide), the Volume filter pill and a Settings row cut off, the compact `CoachTabHeader` gaining `lineLimit(1)`, the wide coach Calendar missing its week-start note, test seams left in release code.

**Tab bar, folded too (user, 2026-12-12: "do it on the side when closed also"):** the Duo's outer screen also has an empty strip on the right (the status bar sits there). The rail is used whenever the window has a trailing safe-area strip at least `Tokens.Wide.railMinStrip` wide, folded or unfolded; content then reserves no bottom space for the bar. A phone without that strip (every ordinary iPhone in portrait) keeps the bottom bar exactly as today. The choice follows the strip the window reports, never the device type.
