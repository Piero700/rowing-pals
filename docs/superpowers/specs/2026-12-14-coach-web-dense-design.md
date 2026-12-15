# Coach web app: dense, Linear-style New version — design

Date: 2026-12-14. Status: written for the user's approval.

**Superseded in part by decision 128 (2026-12-15):** the Old version, the New version switch and Colours B are removed; this look is the only one.

## Intent

The coach web app (rowingpals.com/coach) looks good but feels unpolished. Spacing around controls is inconsistent: the
Coach/Squad filters touch the content below them, the Week/Month switch's halves touch, and the Boat type and Rigging
hints touch their buttons. Today it is the iPhone app on a big screen: a 34 px title, 17 px text, and 44 px rows and
buttons. The user wants a **desk tool**. Coaches sit at a laptop planning a week, so the site should take its look and
its level of polish from Linear's 2026 design refresh (linear.app/now/behind-the-latest-design-refresh).

The refresh rests on two principles, and this work takes both:
1. **Don't compete for attention you haven't earned.** Navigation recedes and the work stays in focus.
2. **Structure is felt, not seen.** Fewer separators, softer contrast, and grouping shown by background shade rather
   than outlines.

Linear also shipped its refresh behind a one-click switch between old and new. The coach app already has one: the
**New version / Old version** switch (decision 125).

## Decisions the user made

- **A desk tool**, not "the app, bigger".
- **Dense like Linear**: smaller text and rows, not the 44 px rows and iOS type sizes.
- **Every coach page.**
- **Approach 1: the New version becomes dense.** The Old version stays exactly as it is, so the existing switch
  compares the two.
- **Look only.** No keyboard shortcuts and no ⌘K search; those can be a separate piece of work later.
- **Inter**, Linear's typeface, for the dense New version.
- **Colour undecided.** A switch flips between **A, the app's cool blue-greys** and **B, warmer greys like Linear's**
  until the user picks one. The approved mockup, with both palettes and the switch, is `docs/design/coach-web-dense-mockup.html`. It is the
  visual reference wherever this document is silent; where they differ, this document wins.

## Goals

- Every page under the New version (`.coach-v2`, set in `CoachShell` when the version is "new") uses the dense sizes,
  type, side bar, header, toolbar, lists, buttons, forms and separators described below. This covers pages that have a
  separate New component (`ByVersion`) and pages that share one component between both versions.
- The spacing problems the user saw are gone in the New version:
  - there is a defined gap between the filter or toolbar row and the content;
  - the view tabs have an inset;
  - hints sit a set distance from their controls and line up with them.
- A **Colours: A / B** switch, next to the version switch at the foot of the side bar, swaps the dense palette. It is
  remembered the same way the version is, and `?colours=a|b` in the URL sets it, like `?version=new`.
- The copy in the New version says "click", or uses neutral words, instead of "tap".
- The docs match: CLAUDE.md (the web app line and the Current focus), a new decision in `docs/design/v2-decisions.md`,
  and a checklist in `docs/testing/` that ends with a keep-or-drop list.

## Non-goals

- The Old version: nothing changes in it, not one pixel.
- The rower page at `/go`: no change. It shares `web/src/tokens.css`, so dense values must never go into `:root`.
- The iPhone app: no change to `DesignSystem/` or its palette.
- Keyboard shortcuts, ⌘K, command menus, and any new features or data. Layout moves only where the dense pattern
  needs them (header, toolbar, detail beside the list). The same actions stay, with the same database calls.
- Fixing the React #185 crash in the sideways boat strip. That is a separate bug fix.

## Anti-goals (a failure even if it works)

- The dense look leaking into the Old version or `/go`.
- Text too faint to read. Body text needs at least 4.5:1 contrast on its ground and secondary text 3:1, in both
  palettes and in light mode. Linear's "softer" is about separators, never text.
- Proportional numerals anywhere. Inter needs `font-variant-numeric: tabular-nums` (Inter supports `tnum`).
- Gradients (decision 100).
- Hard-coded values in components. Every dense size and colour is a named CSS variable.
- Controls that can't be used on a touch iPad. Hit areas can be smaller than 44 px (a deliberate change, recorded in
  the new decision), but no smaller than 24 × 24 px (WCAG 2.2 AA target size).

## Constraints

- Web code lives in `web/` (React, Vite, TypeScript, Vitest). The coach app is built by `vite.coach.config.ts`.
- The dense tokens go in a selector scoped to `.coach-v2`, plus `.coach-v2[data-colours="b"]` for palette B, never in
  `:root`. They override the shared token names (`--font-body`, `--row-height` and so on) inside the New version, and
  add new names (below) where the shared ones don't fit.
- Inter is **self-hosted**: woff2 files in the coach build, no Google Fonts request, so no third-party request to
  privacy-review. Inter is under the SIL Open Font License; keep its licence file next to the fonts. Use the variable
  font, or the weights 400, 500 and 600. Load it only in the coach app, never in `/go`.
- Fallback stack: `Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif`.
- Light mode (`prefers-color-scheme: light`) must still work in the New version. Palette A and B in dark mode are
  defined below. For light mode, A keeps today's light values; B gets warm equivalents chosen by the builder, under the
  same contrast rule.
- The tests in `web/` must stay green (`npx vitest run`, `tsc -b`). Tests that assert New-version class names or copy
  change with them; Old-version tests must not change.
- The checks in `docs/testing/coach-web-usability-pass.md` must still pass on the New version, read at the new density.

## The dense system (values from the approved mockup)

**Type (Inter)**

| Use | Size | Weight |
|---|---|---|
| Body, rows, controls | 13 px | 400; 500 for emphasis |
| Page title in the header row | 14 px | 600 |
| A detail's title | 15 px | 600 |
| Day headings, counts, tags, side bar group labels | 11–12 px | 400–500 |

The only larger type is a stat figure (Needs you totals, Club overview): at most 22 px, weight 600.

**Sizes**

| Item | Size |
|---|---|
| List row | 32 px |
| Side bar row | 28 px |
| Header row | 44 px |
| Toolbar row | 40 px |
| Button | 26 px tall, 6 px corners |
| Chip | 24 px |
| View tabs | 2 px inset track, 7 px track corners, 5 px segment corners |
| Panels | 8 px corners |
| Detail property row | 28 px |
| Spacing | 4-point grid (4, 8, 12, 16, 24, 32) |

**Layout**
- **Side bar:** 200 px wide, with words and a 14 px icon for each page. The active page is ink on a faint fill, not
  blue. Counts are small grey numbers on the right. The club name sits at the top, and the "Club" group has its own
  label.
- **Content:** one panel inset 8 px from the window, with an 8 px corner and a 1 px edge.
- **Header row:** the page title and a breadcrumb on the left. On the right, quiet text buttons and at most **one**
  filled blue main action per page (+ Add, Save, New…).
- **Toolbar row:** directly under the header, with a hairline between them. It holds the view tabs (Week/Month and
  similar), the filters as chips ("+ Coach", "Squad: Senior men ✕"), and paging (‹ This week ›) on the right. This
  replaces today's labelled Coach/Squad boxes; the filter's behaviour, including `withFilterQuery`, stays the same.
- **Lists:** flat rows with day or group headings and a hover fill. The selected row has a fill and a 2 px brand-blue
  bar on its left. Rows are not boxed in cards.
- **Detail beside the list:** where a page already opens a panel (Calendar, Rowers, Workouts and others), the detail
  is a 260–320 px column at the right. Its properties are label-and-value rows, with its actions as small buttons
  below them.
- **Forms** (crewing a boat, editing a practice, Club sections): grouped rows at 32 px. Choices such as Boat type are
  compact segmented tabs or small chips, not 44 px boxes. Hints sit 4 px below their control, in 12 px faint text,
  aligned to the control's left edge.
- **Separators:** a hairline only between header, toolbar and content, and between list groups. Cards show grouping
  by a background step, not an outline.

**Palette (dark)**

| Token | A · app colours | B · warmer greys |
|---|---|---|
| ground (outside the panel) | #101114 | #111110 |
| card (panel) | #16171b | #171716 |
| raised (selected tab) | #292c34 | #2c2b29 |
| well (tab track, set chip) | #1b1c21 | #1d1c1b |
| edge (panel border) | #2b2d34 | #2e2d2b |
| separator | #24262c | #262523 |
| hover / selected fill | #1f2127 | #21201e |
| ink | #f7f8fc | #f6f5f2 |
| secondary | #bbc0ce | #bdbab4 |
| faint | #8f96a5 | #85827c |
| side bar text | #8f96a5 | #95928b |

The accents keep their jobs in both palettes (CLAUDE.md table): brand blue for the main action, links and selection;
success green for "coming"; error red for destructive actions; records purple and rank gold as today. The "faint"
values must pass the 3:1 contrast check against their grounds; if one doesn't, lighten it and note it.

## Approaches considered

1. **Make the New version dense** *(picked)*. The New version is restyled page by page, the Old version stays, the
   existing switch compares the two, and a colour switch sits beside it. Reuses what exists, keeps `/go` safe, leaves
   one look in the end, and is how Linear shipped. Its cost: the usability pass's browser test and the dense look are
   judged together.
2. **A separate Dense switch.** Density judged on its own, at the price of four combinations to check and two size
   systems to maintain.
3. **Replace the look outright.** The simplest code, but no comparison, and the riskiest for `/go`.

## Calls made in writing this up (the user can overrule any of them)

1. **Palette A is the default.** The Colours switch is temporary: when the user picks, the other palette and the switch
   are deleted, so keep the palette code in one removable block. Both palettes get the contrast checks until then.
2. **Shared pages switch their markup with `useVersion()`.** Where a page is one component for both versions, the
   New version renders the dense header, toolbar and list markup (via shared New-only pieces such as a page header and a
   toolbar), and the Old version renders exactly today's markup. The existing `ByVersion` pages are restyled in their New
   component. Old-version tests stay as they are; New-version tests are added or updated.
3. **Narrow windows.** Below the wide breakpoint (`useWide` false: iPad portrait, small windows) the side bar collapses
   to a 48 px column of 14 px icons, each with a hover label, and opens to 200 px when clicked. A detail panel opens over
   the list instead of beside it. Nothing else changes with width.
4. **Detail beside the list** only where a page already opens a detail panel today. No page gains a new panel.
5. **Colours switch** shows only while the New version is on. It is stored like the version (same store pattern),
   `?colours=a|b` sets it, and `data-colours` sits on `.coach-shell`.
6. **Inter** is the variable woff2, subset to Latin, preloaded in the coach app only, with `font-display: swap`. No
   size budget beyond that.
7. **Sizes against the 24 px minimum:** a control drawn smaller than 24 px gets a bigger hit area (padding or a pseudo-
   element) so its look stays as specified. If a colour fails a contrast check, lighten it and note it.
8. **"Tap" copy** changes only in the New version. Where the text sits in a shared component it is chosen by version,
   so the Old version's words stay the same.

## Left to the builder

- How the dense rules are organised in CSS (a separate file such as `coach-dense.css`, or sections of `coach.css`).
- The order the pages are converted in. The shell (side bar, header, toolbar) comes first, then Needs you, Calendar,
  Rowers, Club overview, and the rest.
- Exact icon artwork in the side bar. Use what the web already has, at 14 px.
- Warm light-mode values for palette B, under the contrast rule.
- Small layout adjustments a page needs to fit the header / toolbar / list / detail pattern, provided no action, data
  or behaviour is lost.
