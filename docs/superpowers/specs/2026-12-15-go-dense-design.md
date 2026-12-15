# Rower web page (/go): the coach app's dense look, behind a New version switch — design

Date: 2026-12-15. Status: built (user, 2026-12-15: "just do it"), decision 127. Built without a separate plan. As built, the header's faint breadcrumb shows from 1024 px up only: on a phone the week chips already say it and the header needs the room.

**Superseded in part by decision 128 (2026-12-15):** the Old version, the New version switch and Colours B are removed; this look is the only one.

## Intent

The user asked to "make rowingpals.com/go have the same look" as the coach web app's dense, Linear-style New version
(decision 126, spec `2026-12-14-coach-web-dense-design.md`). The reading the user did not correct: rowers and coaches
should meet **one Rowing Pals on the web**, not two products that happen to share data.

/go is the page rowers without an iPhone reach from the WhatsApp link (decision 110): sign in, set up, then **Your
week** (This week / Next week, Available · Can't, Can you race?, check in) and **Account**. Most rowers open it on a
phone. Today it is a 480 px column in the iPhone app's style: system font, 17 px text, 44 px rows (`web/src/tokens.css`).

## Decisions the user made (2026-12-15)

- **Same look, phone sizes.** /go takes the dense look (Inter, the dense greys, hairlines, quiet buttons with at most
  one filled blue button, a header row with a faint breadcrumb, chips instead of segmented controls) but keeps sizes
  made for thumbs on a phone: **15 px text and 44 px tap targets**. Above **1024 px** wide it uses the coach app's dense
  sizes (13 px text, 32 px rows, 24 px minimum hit area).
- **Behind a switch.** A New version / Old version switch, like the coach app's, plus `?version=new` / `?version=old`
  on the link. The Old version stays exactly as /go is today.
- **Colours A only** on /go: the cool blue-greys. No colours switch and no `?colours=` on /go.
- **Approach 2, shared colours.** The dense colour and type values move into one shared file used by both the coach
  New version and the /go New version, so the two cannot drift. /go gets its own layout rules.

## Goals

- Every /go screen under the New version uses the dense look: sign in, create account, verify code, reset password,
  username, birth date, join club, waiting, Your week (with its day cards, practice, event, workout and water rows, and
  the reason sheet) and Account.
- On a phone (under 1024 px): 15 px body text, 44 px minimum tap target for every control, one column no wider than
  today's 480 px. At 1024 px and up: 13 px text, 32 px rows, 24 px minimum hit area, the column may widen to the
  coach app's readable width (builder's call, a token).
- One filled blue button per screen at most (the screen's main action: Sign in, Create account, Continue, Save on the
  reason sheet). Everything else is a quiet button or a link.
- Header row on each screen: the title and a faint "/ …" breadcrumb where there is something to name (Your week /
  This week; Account). Coach tools and Account move into that header row as quiet links.
- This week / Next week becomes chips; Available / Can't and the race answers become chips with the chosen one marked.
- The palette is A in dark and light mode, with the coach app's contrast floors: body text at least 4.5:1, secondary
  text at least 3:1 on its ground.
- Numbers keep tabular figures.

## Non-goals

- No new features, no new data, no change to what any screen does or which database calls it makes.
- No side bar on /go: it has two places (week, account), so a header row is enough.
- No change to the iPhone app, to the coach app's Old version, or to how the coach New version looks.
- No colours switch on /go.

## Anti-goals (a failure even if it works)

- The Old /go changing by a single pixel, or loading Inter.
- Tap targets under 44 px on a phone in the New version.
- /go and the coach New version showing different greys for the same role (that is what the shared file prevents).
- Text below the contrast floors in either mode.
- Gradients (decision 100) or proportional numerals.

## Approaches considered

1. **A separate copy for /go** (`go-dense.css` with its own colour values). Nothing in the coach app is touched, but
   the colours live in two places and can drift once the user settles the palette.
2. **Shared colours, separate layouts — chosen.** Move the dense palette and type values (the colour block for palette
   A dark and light, the font stack, the type sizes) out of the top of `coach/coach-dense.css` into one shared file
   that both apps import. The coach file keeps palette B and all its layout rules. /go adds its own scoped file of
   layout rules.
3. **Restyle today's /go directly.** Ruled out by the switch decision.

## How it fits together

- **Scope.** The shared values apply under `.coach-v2` (coach New version) and under a new `.go-v2` class (the /go New
  version), set on /go's root element when the version is "new". Every /go dense rule sits under `.go-v2`, the way
  every coach dense rule sits under `.coach-v2` today. Palette B stays coach-only
  (`.coach-v2[data-colours="b"]`).
- **Shared file.** Builder names it (e.g. `web/src/dense-tokens.css`). It holds the `--d-*` colour, font and type
  tokens and the light-mode palette A. The coach app's look must come out identical: same computed values on every
  coach page in both palettes.
- **Phone first.** /go's dense rules set phone sizes by default (15 px text, 44 px targets, through `--d-*`-style
  tokens of its own) and switch to the coach app's dense sizes in a `@media (min-width: 1024px)` block, the one place
  literal px may appear (the same ruling as the coach app: literal px only in `@container`/`@media` preludes).
- **The switch.** Stored separately from the coach switch (`rp.go.version`, same tab-then-device rules as the coach's
  `versionStore`), so testing the coach app never flips /go. `?version=new|old` on the /go link sets it. The switch
  itself is a row at the foot of the Account screen, "New version", in both versions. Default: Old.
- **Inter on /go.** The /go entry loads the same self-hosted Inter Latin subset as the coach app, only used under
  `.go-v2`; the browser fetches the font only when New version text uses it. The existing guard test
  `goPageDoesNotLoadDenseOrInter` changes to assert the new rule: /go may load Inter and the shared tokens, but never
  `coach-dense.css`. The Inter licence file must be served under /go too.

## Tests the builder must keep or add

- Every /go dense selector starts with `.go-v2`; every coach dense selector still starts with `.coach-v2`; the shared
  file's selectors are only `.coach-v2` and `.go-v2` (and their light-mode media block).
- Palette A contrast floors in dark and light, read from the shared file (the existing `densePaletteContrast`, moved).
- The coach app's computed tokens are unchanged by the move (palette A and B, dark and light).
- /go Old version renders with no `.go-v2` class; New version adds it; `?version=new` and the Account switch both work
  and survive a reload.
- On a 375 px wide window in the New version, every button, link and chip on Your week and Account is at least 44 px
  tall and wide (hit area).
- At most one filled blue button on each /go screen.

## Calls made after the builder check (Claude's, for the user to check)

1. **Where the class sits.** On /go the New version puts `go-v2` on `<html>`, so the page background, overscroll and
   any portalled sheet backdrop take the dense greys too. The coach app keeps its class where it is today.
2. **New markup, Old untouched.** Screens that need different markup (header row, breadcrumb, chips, Coach tools and
   Account in the header) get a New branch, the way the coach app does with `ByVersion`. Old renders today's markup,
   and its existing tests stay as they are.
3. **The 44 px floor** applies to every control on every /go screen in the New version on a phone. The one exception
   is a link inside a sentence (for example Terms and Privacy in the legal line), which keeps its line height.
4. **Reaching the switch.** Use the Account switch, or `?version=new` on any /go link, including sign-in and setup. It
   follows the coach store's tab-then-device rules and survives the sign-in redirects.
5. **One filled button.** The filled button is the screen's main action (Sign in, Create account, Continue, Save).
   Google sign-in is a quiet button. Sign out is a quiet row, and Delete account is a quiet red row.
6. **The switch row in Old.** The "New version" row at the foot of Old's Account screen is the one allowed change to
   the Old version: you couldn't turn the New version on without it. The coach app's switch works the same way.
7. **The split.** The shared file holds the colours (palette A, dark and light), the font stack and the type scale.
   Coach-only sizes, `--d-disabled` and palette B stay in `coach-dense.css`. The guard tests move with what they read.

## Left to the builder

The shared file's name; the exact /go tokens for phone sizes; the readable column width at 1024 px and up; where the
breadcrumb names something; how the reason sheet sits on a laptop (sheet or inline). Each of these is a token or a
small markup choice, recorded in the plan.

## Docs to update when built

Decision 127 in the decisions file where decision 126 lives, `CLAUDE.md` "Current focus", and a phone-and-laptop
checklist `docs/testing/go-dense.md` ending with the keep-or-drop list.
