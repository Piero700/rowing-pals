# Looks and ideas the user rejected

Things that were built, drawn or proposed and then turned down. **Never bring one back**, whether in
the app, the web apps, the website, a canvas mockup or a chat widget, unless the user asks for it again.
`/rp-verify` and `/rp-ux-review` check new work against this list.

When the user turns something down, add a row here in the same change: what it was, what replaced it,
and the user's words or the decision number. Started 2026-12-18 from `v2-decisions.md` and the
user's feedback.

## Look

| Rejected | Instead | Source |
|---|---|---|
| Gradients on buttons, cards, fills or fades ("tacky and cheap") | Solid colours. The only exception is the glass rim in `GlassSurface` | D100, 2026-11-05 |
| Simplified boats: flat hulls, dots for seats, a boat on a plain grey card, diagram-style shells (including the 4 Dec options A/B/C) | The realistic race-graphic boat, top down, to scale, on blue water, at any size; show fewer boats rather than simpler ones | D113–114; user angry about it 2026-12-15 |
| Boats standing upright, stern at the top | Race-graphic boats (above) | D74 → D88 → D113 |
| A stock iOS `TabView` tab bar | The floating, detached split glass bar (rail on the Duo) | User, 2026-09-18 ("do not cut corners") |
| Apple's SF Symbols as the app's icons | The canvas's own icons (thin outline, 24 grid, round caps); the same icons on the web | D80, D129 |
| Inter in the iPhone app | SF Pro in the app. (Inter is right for the coach web app and /go, D126) | D13 |
| Flat translucent rectangles called "glass" | Glass with a darkened outer edge and a specular top rim | CLAUDE.md |
| Label-above-box form fields, or a card per row | Grouped rows: one card per group, 12 pt corners, hairline edge, 44 pt rows, Save top right | D97, D99 |
| Proportional figures for any number a user reads | `.monospacedDigit()` / tabular numerals everywhere | CLAUDE.md |
| A colour outside its job (e.g. gold on anything but #1 and rank movement) | Each accent keeps its one job (CLAUDE.md palette) | D5 |
| Restyling the main website (`marketing/website`) to match the web apps | The website keeps its own look | D128 |
| The web apps' warmer greys (Colours B), and Old / New version switches | One version of each page, in the cool greys | D128 |

## Layout and features

| Rejected | Instead | Source |
|---|---|---|
| An app-wide "Global" / "All" scope on the feed, rankings or posts | Following and My club; a post's "Everyone" means clubmates + followers | 2026-09-17, D17 |
| One live post per user (prototype behaviour) | The full multi-post feed history | D1 |
| Water logging, an Erg / Water source filter, a Water leaderboard | Erg only (may return only if the user asks) | D54 |
| CSV export of your metres | Everything stays in the app | D4, D15 |
| An app-icon picker in Settings | No icon section | D14 |
| Quiet hours | Removed (row, sheet and server use) | D36 |
| A "✓ Photo-verified" label on workouts and posts | Verification still runs; it is not labelled | D38 |
| Weight classes or age groups in any ranking; bodyweight or age shown publicly | Private inputs to predictions only (coaches may see them, D35) | D30 |
| A "Who can comment" setting | You can comment on any post you can see | D33 |
| A next-practice availability card on the Feed | Availability is answered in Calendar (and on the session's own page) | D84 |
| iPhone Duo extras: boat band, drag between boats, one Save, chips, "You #N", extra leaderboard columns, Profile "More" | The phone's own content side by side and bigger, nothing added | D118 revision, 2026-12-12 |
| A wide layout on an ordinary iPhone turned sideways | Wide needs 700 pt **and** the Duo's right-hand strip | D118 |
| Invented prediction numbers or an algorithm of my own | The user's Pace Engine only | D2 |

## Words

| Rejected | Instead | Source |
|---|---|---|
| "pace", "cadence", "spm" | **split**, **rate** | CLAUDE.md vocabulary, D94 |
| "rowing machine" (in code) | **erg** | CLAUDE.md |
| "practice", "workout", "land session" in web copy | **session**; on the water an **outing**, on the erg an **erg session**, in the gym a **gym session** | D129 |
| US spelling ("meters") | UK English ("metres") | CLAUDE.md |
| Explanatory text hard-coded so it never goes away | `.guidance()` / `GuidedText`, hidden after 7 days or when turned off | D98 |
