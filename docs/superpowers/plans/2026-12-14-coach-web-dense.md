# Coach web app: dense, Linear-style New version — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every coach web page in the New version takes a dense, Linear-style look (Inter, 13 px, 32 px rows, quiet side bar, header + toolbar rows), with an A/B colour switch, while the Old version and `/go` stay exactly as they are.

**Architecture:** Mostly CSS. A new stylesheet `web/src/coach/coach-dense.css`, imported after `coach.css` by the coach entry only, holds every dense rule, each scoped under `.coach-v2` (palette B under `.coach-v2[data-colours="b"]`). It redefines the shared token names inside the New version and restyles the existing classes page by page. Markup changes only where the dense pattern needs it: the filter as chips, the narrow side bar, and the Colours switch. Those changes branch on `useVersion()`, so the Old version's markup stays byte-for-byte the same.

**Tech Stack:** React 18, TypeScript, Vite 8 (`vite.coach.config.ts`), Vitest + Testing Library (jsdom), and plain CSS custom properties. Inter comes from `@fontsource-variable/inter` (SIL OFL), bundled into the coach build, so the font is self-hosted with no third-party request.

**Spec:** `docs/superpowers/specs/2026-12-14-coach-web-dense-design.md`. Visual reference: `docs/design/coach-web-dense-mockup.html`. Where the mockup and the spec differ, the spec wins.

## Global Constraints

- The Old version must not change by a single pixel. No rule in `coach-dense.css` may match outside `.coach-v2`, and no Old-version markup or copy changes.
- `/go` (`web/src/main.tsx`) must not change. Nothing dense goes in `:root` or `web/src/tokens.css`, and Inter is never imported by `/go`.
- Type (Inter, falling back to `-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif`):

  | Use | Size | Weight |
  |---|---|---|
  | Body, rows, controls | 13 px | 400; 500 for emphasis |
  | Page title | 14 px | 600 |
  | A detail's title | 15 px | 600 |
  | Day headings, counts, tags, side bar group labels | 11–12 px | 400–500 |
  | Stat figures | at most 22 px | 600 |

- Sizes:

  | Item | Size |
  |---|---|
  | List row | 32 px |
  | Side bar row | 28 px |
  | Header row | 44 px |
  | Toolbar row | 40 px |
  | Button | 26 px, 6 px corners |
  | Chip | 24 px |
  | View tabs | 2 px inset track, 7 px track corners, 5 px segment corners |
  | Panels | 8 px corners |
  | Detail property row | 28 px |
  | Spacing | 4-point grid: 4 / 8 / 12 / 16 / 24 / 32 |
  | Side bar, wide | 200 px |
  | Side bar, narrow | 48 px |
  | Detail column | 260–320 px |
  | Content panel | inset 8 px, 1 px edge |

- Palettes (dark): use the spec's table exactly. A is the default. Light mode: A keeps today's light values; B gets warm equivalents.
- Contrast: body text at least 4.5:1 on its ground, secondary and faint text at least 3:1, in A and B, dark and light. If a value fails, lighten it and note it in the commit.
- Every numeral uses `font-variant-numeric: tabular-nums`. No gradients. Every dense value is a named CSS variable defined once in the token block of `coach-dense.css`. No literal px or hex appears outside that block.
- Hit areas are at least 24 × 24 px. A smaller visual gets a larger hit area through padding or `::before`; its look doesn't change.
- One filled brand-blue main action per page header at most. Everything else is a quiet text button.
- UK English. In the New version, copy says "click" or uses neutral words. In shared components the text is chosen by version, so the Old version keeps "tap".
- No keyboard shortcuts, no ⌘K, and no new features, data or database calls.
- Tests: `cd web && npm test` and `npx tsc -b` stay green. Existing Old-version tests are not edited.
- Commit by path, ending with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Never commit `Package.resolved`, `.agents/`, `.codex/`, `AGENTS.md` or `node_modules/`.

## Review Focus

1. **Dense rules leaking into the Old version.** Every selector in `coach-dense.css` must start with `.coach-v2`. Pinned by `denseCssIsScopedToNewVersion` (Task 1).
2. **Inter or the dense sheet reaching `/go`.** `web/src/main.tsx` imports neither. Pinned by `goPageDoesNotLoadDenseOrInter` (Task 1).
3. **A bad or blocked `?colours=` value.** `?colours=x` or blocked storage falls back to the stored choice, then A, and never throws. Pinned by `coloursStore` tests (Task 2).
4. **The narrow side bar left open, or a trap.** It closes after a page is picked and on Escape, and the main content stays reachable. Pinned by `narrowSideBarOpensAndCloses` (Task 3).
5. **Text that fails contrast in one palette or mode.** Pinned by `densePaletteContrast` (Task 1), which reads the token block and checks every text/ground pair.

---

### Task 1: Dense tokens, Inter, and the guard tests

**Files:**
- Create: `web/src/coach/coach-dense.css` (only the token block in this task)
- Create: `web/src/coach/denseCss.test.ts`
- Modify: `web/src/coach/main.tsx` (import the Inter Latin variable CSS, then `./coach-dense.css` after `./coach.css`)
- Modify: `web/package.json` (add the `@fontsource-variable/inter` dependency, exact version pinned)

**Interfaces:**
- Produces: CSS variables under `.coach-v2`, used by every later task.
  - The new dense names: `--d-ground --d-card --d-raised --d-well --d-edge --d-sep --d-hover --d-ink --d-sec --d-faint --d-nav --d-row --d-side-row --d-header --d-toolbar --d-btn --d-chip --d-radius-btn --d-radius-panel --d-radius-track --d-radius-seg --d-side-wide --d-side-narrow --d-detail --d-inset --d-font --d-text --d-text-small --d-title --d-detail-title --d-stat --d-gap-1 … --d-gap-6` (4 / 8 / 12 / 16 / 24 / 32).
  - The shared names, redefined under `.coach-v2` to dense values: `--font-sans --font-body --font-subhead --font-footnote --font-title --font-large-title --row-height --radius-card --base --surface-card --surface-raised --surface-line --ink-primary --ink-secondary --ink-faint`.

- [ ] **Step 1: Write the failing tests** in `denseCss.test.ts`. Read the files with `fs` and `path` relative to the test file.
  - `denseCssIsScopedToNewVersion`: strip the comments from `coach-dense.css`, and split out each rule's selector list (text before `{`, ignoring `@media`/`@supports` wrappers and `@font-face`). Expect every comma-separated selector to start with `.coach-v2`.
  - `goPageDoesNotLoadDenseOrInter`: `web/src/main.tsx` contains neither `coach-dense.css` nor `fontsource`.
  - `densePaletteContrast`: parse the `--d-*` colour values from the `.coach-v2` block (A dark), the `.coach-v2[data-colours="b"]` block (B dark), and their `@media (prefers-color-scheme: light)` counterparts. Compute WCAG relative-luminance contrast. Expect:
    - `--d-ink` on `--d-card` and on `--d-ground` ≥ 4.5;
    - `--d-sec`, `--d-faint` and `--d-nav` on `--d-card` and `--d-ground` ≥ 3.
- [ ] **Step 2: Run** `cd web && npx vitest run src/coach/denseCss.test.ts`. Expected: FAIL, because `coach-dense.css` is missing.
- [ ] **Step 3: Add the dependency and write the token block.** Add the dependency with `npm install --save-exact @fontsource-variable/inter` (the user's OK for this download is asked when the plan is handed over). Write the token block with the spec's palette and sizes. Set `font-family: var(--d-font)` and `font-variant-numeric: tabular-nums` on `.coach-v2`. Import the Latin-only variable CSS of the package in `coach/main.tsx`; check the package's file list for the exact Latin `wght` file name.
- [ ] **Step 4: Run** the test file, then `npm test` and `npx tsc -b`. Expected: all PASS.
- [ ] **Step 5: Live check.** `npm run build:site`, then `npx vite preview -c vite.coach.config.ts --port 5174` (launch entry `coach-web`). With `?version=new`, the computed `font-family` of `.coach-main` starts with `"Inter`. With `?version=old`, nothing has changed.
- [ ] **Step 6: Commit** `web/src/coach/coach-dense.css web/src/coach/denseCss.test.ts web/src/coach/main.tsx web/package.json web/package-lock.json`: "Coach web: dense tokens and Inter for the New version".

### Task 2: The Colours A/B switch

**Files:**
- Create: `web/src/coach/version/coloursStore.ts`, `coloursStore.test.ts`
- Modify: `web/src/coach/version/VersionContext.tsx` (add colours to the context), `web/src/coach/shell/CoachShell.tsx` (`data-colours` on `.coach-shell`, New version only), `web/src/coach/shell/SideBar.tsx` (the switch, New version only), `web/src/coach/coach-dense.css` (the switch's style)
- Test: `web/src/coach/shell/CoachShell.test.tsx` (new cases only)

**Interfaces:**
- Produces:
  - `type CoachColours = "a" | "b"`;
  - `readColours(search: string): CoachColours`;
  - `storeColours(c: CoachColours): void`;
  - `useVersion()` now also returns `colours: CoachColours` and `setColours(c: CoachColours): void`.
- Store keys: `rp.coach.colours` (local) and `rp.coach.colours.tab` (session). The URL parameter is `colours`. The order is the same as `readVersion`: parameter, then tab, then stored, then `"a"`.

- [ ] **Step 1: Write the failing tests.**
  - `coloursStore.test.ts`:
    - `readColours("?colours=b") === "b"`, and the choice is kept for the tab;
    - `readColours("?colours=x")` falls back to the stored value, then `"a"`;
    - with `localStorage.getItem` throwing, `readColours("")` returns `"a"` without throwing;
    - `storeColours("b")` sets the local key and clears the tab key.
  - `CoachShell.test.tsx`:
    - `coloursSwitchOnlyInNewVersion`: with `?version=old` there's no element named "Colours". With `?version=new`, a `role="radiogroup"` named "Colours" holds radios "A" and "B", and A is checked.
    - `coloursSwitchSetsDataAttribute`: clicking B sets `data-colours="b"` on `.coach-shell`. The Old version has no `data-colours` attribute.
- [ ] **Step 2: Run** those tests. Expected: FAIL.
- [ ] **Step 3: Implement**, copying `versionStore`'s pattern. The switch sits directly under the New version switch: a "Colours" label and two 24 px segments, A and B. Each has a `title`: "App colours" for A, "Warmer greys" for B.
- [ ] **Step 4: Run** `npm test` and `npx tsc -b`. Expected: PASS.
- [ ] **Step 5: Commit**: "Coach web: Colours A/B switch for the dense New version".

### Task 3: The dense shell — side bar, content panel, narrow side bar

**Files:**
- Modify: `web/src/coach/shell/SideBar.tsx`, `web/src/coach/shell/CoachShell.tsx`, `web/src/coach/coach-dense.css`
- Test: `web/src/coach/shell/SideBarDense.test.tsx` (new)

**Interfaces:**
- Consumes: Task 1's tokens and Task 2's `useVersion().version`.
- Produces: `.coach-v2 .coach-main` as the content panel. Later tasks style the inside of the panel only.

- [ ] **Step 1: Write the failing tests** in `SideBarDense.test.tsx`, rendering in the New version with `matchMedia` mocked narrow (`< 1024`):
  - `narrowSideBarOpensAndCloses`:
    - a button named "Open menu" with `aria-expanded="false"`; clicking it sets `aria-expanded="true"` and the labels can be seen;
    - clicking the "Calendar" link closes it;
    - pressing Escape closes it.
  - `wideSideBarShowsClubNameAndGroup`: wide, the club name shows, and a "Club" group label sits before Announcements.
  - `oldVersionSideBarUnchanged`: in the Old version there's no "Open menu" button and no group label, and the side bar's class list is exactly what it was.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** In the New version only:
  - **Side bar:** `--d-side-wide`, rows at `--d-side-row`, 14 px icons, `--d-nav` text. The active link gets `--d-ink` on `--d-hover`, not blue. The Needs you count is small `--d-faint` text on the right. The brand block shows the club name only. A "Club" group label replaces `gapBefore` before Announcements.
  - **Narrow window:** a `--d-side-narrow` icon column with an "Open menu" toggle that opens the labels over the content, at `--d-side-wide`.
  - **Content panel:** `.coach-main` is a `--d-card` panel inset `--d-inset`, with a `--d-radius-panel` corner and a 1 px `--d-edge` border, on a `--d-ground` page.
- [ ] **Step 4: Run** `npm test` and `tsc -b`. Expected: PASS.
- [ ] **Step 5: Live check** at 1440, 1280 and 800 px, Old and New. The New version matches the mockup's side bar and panel; the Old version looks as before. Take a screenshot of each.
- [ ] **Step 6: Commit**: "Coach web: dense side bar and content panel".

### Task 4: Shared dense pieces — header row, toolbar, buttons, view tabs, chips, lists, grouped rows, hints

**Files:**
- Modify: `web/src/coach/shared/CoachFilterBar.tsx` (the New-version chip markup), `web/src/coach/shared/Hint.tsx` (only if the spacing can't be set by CSS), `web/src/coach/coach-dense.css`
- Create: `web/src/coach/shared/CoachFilterChips.test.tsx`

**Interfaces:**
- Consumes: `useVersion()` and `resolveFilter`, `needsPrompt` and `withFilterQuery` from `shared/coachFilter.ts`, unchanged.
- Produces: dense rules for the classes every page uses, so page tasks only adjust: `.cal-head`, `.pe-head`, `.ny-head`, `.cmp-section-head`, `h1` inside `.coach-page`, `.cal-head-button`, `.cal-segment`, `.cmp-select`, `.cmp-card`, `.cmp-table`, `.cmp-td`, `.list-panel`, `.cf-bar`, `.form-notice`, and the grouped-row classes from `web/src/components/GroupedRow.tsx` and `GroupedCard.tsx` when inside `.coach-v2`. Also one utility class, `.d-primary`, for a page's single filled main action.

- [ ] **Step 1: Write the failing tests** in `CoachFilterChips.test.tsx`:
  - `newVersionFilterIsChips`: in the New version, the filter shows buttons "Coach: All" and "Squad: All". Choosing a squad shows "Squad: <name>" and a clear button named "Clear squad", and `onChange` gets the same `CoachFilter` the selects produced.
  - `oldVersionFilterStillSelects`: in the Old version, the two `<select>` elements labelled "Coach" and "Squad" are still there.
  - `chipsKeepFilterInAddress`: picking a coach calls `onChange` with the same object shape, so `withFilterQuery` keeps working.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - **Chips:** in the New version, each chip is a `--d-chip` button opening a small menu (`role="menu"`, closed by Escape or a click outside) with the same options. "All" reads as an unset dashed chip, and a set chip has a clear button.
  - **Header row:** the page head becomes a `--d-header` row: title at `--d-title`, actions on the right as `--d-btn` quiet text buttons, and a hairline `--d-sep` below.
  - **Toolbar row:** the `.cf-bar` and the view tabs form a `--d-toolbar` row with `--d-gap-2` before the content. This is the fix for today's 0 px gap.
  - **View tabs:** `.cal-segment` gets a `--d-well` track with a 2 px inset; the selected segment is `--d-raised`.
  - **Lists:** `.list-panel` rows become flat `--d-row` rows with a hover fill. The selected row has a fill and a 2 px brand bar on its left.
  - **Grouped rows:** 32 px.
  - **Hints:** `.form-notice` sits 4 px below its control, at 12 px in `--d-faint`, with its left edge aligned to the control's.
- [ ] **Step 4: Run** `npm test` and `tsc -b`. Expected: PASS.
- [ ] **Step 5: Live check.** Measure in the browser (`getBoundingClientRect`). In the New version:
  - the gap from the toolbar to the content is ≥ 12 px on Needs you, Calendar and Rowers;
  - the hint-to-buttons gap is 4 px on Boats → a boat, with left edges aligned;
  - the gap between Week and Month segments shows the inset.
  The Old version's values are unchanged (0 px, as measured on 2026-12-14).
- [ ] **Step 6: Commit**: "Coach web: dense header, toolbar, filter chips, lists, hints".

### Tasks 5–9: Pages

Each page task has the same five steps:
1. **Tests:** add New-version tests for any markup the page changes, such as the single primary action or a moved control. Rules: `pageHasOnePrimaryAction` (at most one `.d-primary` in the header); the page's existing tests stay green; Old-version tests are untouched.
2. **Run:** expect the new tests to FAIL.
3. **Restyle:** use only `coach-dense.css` rules under `.coach-v2` plus the Task 4 pieces. Mark the page's one main action with `.d-primary` (in the New version only). Put the page title in the header row and its view tabs and filters in the toolbar row. Where the page already opens a detail panel, the detail is a `--d-detail` column of 28 px label-and-value rows. Where the page has none, it stays one column.
4. **Check:** run `npm test` and `tsc -b`, then do a live check at 1440, 1280 and 800 px in A, B and light mode, comparing with the mockup and the Old version. Report any overflow (`scrollWidth > clientWidth`) and any text under 11 px.
5. **Commit** by path.

- **Task 5: Needs you and Club overview.** `needs/v2/*`, `overview/*`. The totals cards become a background step with the stat at `--d-stat`. The "All 4 / Not answered 3…" filter chips become small `--d-chip` tabs.
- **Task 6: Calendar.** `calendar/v2/CalendarPageV2.tsx` and, inside it: the editors (`PracticeEditor`, `EventEditor`, `EventPage`), `WhosAvailablePage`, `AttendancePage`, `RegisterPage`, `ShareWeekPage`, and the session panel. The primary action is "+ Add" (the Add menu); Share week, Who's available and Attendance are quiet. Paging (‹ This week ›) sits on the right of the toolbar. Practice rows are 32 px, under day headings.
- **Task 7: Rowers and Compare.** `rowers/v2/*` and `compare/*`. The sortable table at 32 px rows, a rower's tabs as view tabs, and the prediction notes as faint 12 px text.
- **Task 8: Boats and crewing.** `boats/*`. Boat type and Rigging become compact segmented tabs (`.cal-segment`-style) instead of 44 px boxes, with the hints spaced per Task 4. The race-graphic boat drawing keeps its scale; only the controls around it get denser. The seat buttons keep a ≥ 24 px hit area. Primary action: "Save boat" on the crewing page, "+ New water session" on the list.
- **Task 9: Workouts, Notepad and Notebook, Announcements, Club, Challenges, Profile.** `workouts/*`, `notepad/*`, `announcements/*`, `club/v2/*`, `challenges/*`, `profile/*`. Club's section index becomes a quiet left list at `--d-side-row`. Destructive actions stay red rows.

### Task 10: "Tap" copy by version

**Files:**
- Modify: each file with user-facing "tap" copy, found with `grep -rniw tap web/src/coach --include='*.tsx' --include='*.ts'`, ignoring comments and identifiers. Today these include `calendar/AddMenu.tsx`, `calendar/BelowMonth.tsx`, `calendar/MonthCard.tsx`, `calendar/RegisterRow.tsx`, `boats/*`, `announcements/*`, `needs/needsYouRules.ts`, `compare/CompareChart.tsx`, `notepad/ErgOrderDialog.tsx` and `share/SharePictureDialog.tsx`.
- Test: `web/src/coach/copyByVersion.test.tsx` (new)

**Interfaces:**
- Produces: `clickOrTap(isNew: boolean, newText: string, oldText: string): string` in `web/src/coach/shared/display.ts`. Rule modules without React take `isNew` as a parameter from their caller.

- [ ] **Step 1: Write the failing tests:**
  - `newVersionSaysClick`: render the Announcements page and Boats → a boat in the New version; no visible text matches `/\btap\b/i`.
  - `oldVersionKeepsTap`: in the Old version, the same text still reads "tap".
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** For each sentence, write the New wording ("click", or neutral, for example "Choose a seat, then a rower"), and leave the Old wording unchanged.
- [ ] **Step 4: Run** `npm test` and `tsc -b`. Expected: PASS.
- [ ] **Step 5: Commit**: "Coach web: New version says click, not tap".

### Task 11: Docs and the checklist

**Files:**
- Modify: `CLAUDE.md` (the Stack line about the coach web app, and the Current focus gets a new top entry), `docs/design/v2-decisions.md` (a new decision 126)
- Create: `docs/testing/coach-web-dense.md`

- [ ] **Step 1: Decision 126.** Write it in the decisions file's own format: the coach web app's New version is dense and Linear-style (Inter, 13 px, 32 px rows, 24 px minimum hit area replacing 44 px on the web coach app only). The Old version and `/go` keep the app's sizes. The A/B colours are temporary.
- [ ] **Step 2: CLAUDE.md.** Add a Current focus entry in the existing style: what's on the branch, the switch, the checklist path, the spec and plan paths, and that there's no migration.
- [ ] **Step 3: The checklist.** Write it in the style of `docs/testing/coach-web-usability-pass.md`, with click-by-click steps:
  - Before you start (`?version=new`, the Colours switch);
  - a section per page from Tasks 3–9, each saying what to look for at a laptop width and in a narrow window;
  - light mode;
  - the Old version unchanged;
  - `/go` unchanged;
  - a closing **Keep or drop** list: dense New version, palette A or B, the chips filter, the narrow side bar.
- [ ] **Step 4: Commit** the three files by path.
