# Who's available by group, and boats inside the practice — design

Date: 2026-12-13 · Decision 123 · Canvas: *Coach week planning · versions*, page "Who's available · 3 versions",
board **V1** (https://claude.ai/artifact/PkW8tXkG6z7bDm5xQK4biU). The board is the visual reference.

## Why

Every Friday or Sunday the coach looks at next week, sees who can come to each practice and plans boats. Today
the coach's Who's available screen (Calendar → Who's available) lists one practice at a time as one long list, with
no way to tell senior men from novice women at a glance. And "Plan boats for this session" makes a **separate water
session that shows as a second item on the calendar** under the practice, which the user called messy: "coaches just
kind of edit a session … they just add their boats and it doesn't repeat. And it stays in the same session."

The user's direction: keep the current design and add to it, don't redesign. "Remain with the current design, but
… make some slight little changes."

## Goals

1. On Who's available, the coach sees **the whole week for everyone at once**, split into **senior men, senior
   women, novice men, novice women**, each in its own colour and clearly apart.
2. Tapping a practice shows **only the rowers who can come**, in the same four groups.
3. Each group **opens and closes** with a tap, in both places.
4. A cox is easy to spot: a **COX pill** on the right of their row in the list.
5. Boats planned for a practice **stay inside that practice**: no second item on the coach's or the rower's Calendar,
   the share picture or the web page. The same for a land workout set inside a practice's time on the coach's day list.

## Non-goals

- No change to the Rowers tab (an earlier idea, dropped by the user).
- No one-page "plan the practice" screen (the earlier plan A, dropped). The boat crewing screen is unchanged.
- No change to how boats look (decision 113 race graphics stay).
- No change to the rower's side of availability (answering Available / Can't).
- No new database tables or columns.

## Anti-goals

- The page must not turn into a new design: the week switch, At a glance, the selected practice's heading, Plan
  boats and Races stay where and as they are.
- Boats must never disappear: a water session whose practice was deleted or cancelled still shows on its own.

## Approaches (for "boats stay inside the practice")

| | Approach | Trade-off |
|---|---|---|
| **A (picked)** | Keep `water_sessions` as is; every place that lists calendar items **folds a water session with a `practice_id` into that practice** instead of listing it. | No migration, nothing to backfill, the crewing screen, sending and alerts untouched. Each reader (coach calendar, rower calendar, share picture, web week) needs a fold rule. |
| B | Move boats onto practices (`session_boats.practice_id`), retire water sessions made from practices. | One source of truth, but a migration with backfill, new RPCs, push text and web changes; much bigger and riskier for the same result on screen. |
| C | Keep both items but draw the water card indented under its practice. | Smallest change, but it's still two items: exactly what the user doesn't want. |

Approach A was recommended earlier in the conversation and matches what the user asked for ("it stays in the same
session"). The rower's Calendar and the web week already fold a land workout timed inside a practice into it, so A
follows an existing pattern.

## Part 1 · Who's available (coach)

Screen: `Features/Calendar/AvailabilityView.swift` + `AvailabilityViewModel`. Top to bottom:

1. **Unchanged:** back button, title, This week / Next week switch, the caption line.
2. **New: four group cards**, above At a glance, in the order Senior men, Senior women, Novice men, Novice women.
   - Each has a **header row you tap to open or close it**: a coloured dot, the group name in the section-heading
     style, "N rowers" on the right and a chevron (pointing down when open). 44 pt tap target.
   - The card holds a **row of practice headings** (day + AM/PM, e.g. "Mon AM"), one column per practice of the week
     in time order; tapping one picks that practice, the same as tapping its At a glance row. The picked column is
     tinted `Accent.brandSoft` and its heading drawn in brand.
   - When open, **one row per rower**: short name ("Tom A.") then ✓ (available, `Accent.success`), ✗ (can't,
     `Ink.secondary`) or – (no answer, `Surface.line`) under each practice. No COX label here.
   - At the foot, always shown, open or closed: a **"Can come" row** on `Surface.raised` with how many of that
     group said Available for each practice.
   - Groups are separated by section spacing (the header sits between cards), so senior men read clearly apart from
     senior women.
   - **Who is in a card (my call):** every rower of that group who is invited to **at least one** practice that week
     (in its audience). "N rowers" counts those rows. Under a practice a rower isn't invited to, the cell is **empty**
     (no mark), so ✗ and – only ever mean "can't" and "no answer". "Can come" counts only invited rowers.
   - A group with nobody invited to any practice that week is left out.
3. **Unchanged: At a glance**, one row per practice with its bar and "N ✓ · N ✗"; tapping picks the practice.
4. **Unchanged: the picked practice's heading** ("Wed 16 Dec · 14:00 water", place).
5. **Changed: Available**, the section heading and count stay; below it, **only rowers who said Available**,
   in the four groups:
   - Each group has a tappable header like above (dot, name, "4 of 5", chevron) and, when open, a card of 44 pt rows:
     avatar, full name, on the right their side ("Bow side") and a ✓. A cox shows the **COX pill** on the right in
     place of the side.
   - A group with nobody available is left out.
6. **Removed:** the "Can't make it" and "No answer yet" lists. (The week grid still shows ✗ and – for each rower.)
7. **Plan boats for this session**: unchanged `.rpGlass` button with the boat icon (shown for every practice, as
   today). Its footnote becomes "Only available rowers are offered when you crew the boats. The boats are saved into
   this practice, so nothing new is added to the calendar." (still `.guidance()`).
8. **Unchanged:** Races.

**Groups.** A rower's group comes from `profiles.gender` (M/F) and `profiles.category` (novice/senior), decision
earlier in this conversation ("From gender + level"). Coxes are placed by their gender and category like anyone else.

**Open/closed state.** All groups start open. The week cards and the Available groups each remember their own
open/closed state while the screen is up (not saved between visits). Changing week or practice keeps it.

**Group colours** (new tokens, one job: marking these four groups; never used elsewhere):

| Token | Dark | Light |
|---|---|---|
| `Group.seniorMen` | `#F59E5B` | `#A85413` |
| `Group.seniorWomen` | `#A6E06A` | `#4D7A12` |
| `Group.noviceMen` | `#4FC8D6` | `#0E7C88` |
| `Group.noviceWomen` | `#F38BB8` | `#B0306A` |

**COX pill** (new small component): capsule, 20 pt tall, 8 pt side padding, "COX" 11 pt bold with slight tracking,
`Ink.primary` text on the glass surface (`glassSurface(in: Capsule())`), not brand blue, because it can't be tapped.

**Wide (iPhone Duo).** Same content in `.readableColumn()`; no extra layout (decision 118: nothing added).

**Accessibility.** Each group header reads "Senior men, 5 rowers, expanded / collapsed". Each tick cell reads
"Tom Ashworth, Mon 06:30, available / can't / no answer". All numerals monospaced.

## Part 2 · Boats stay inside the practice

A water session **belongs to a practice** when its `practice_id` is set and that practice is in the loaded range and
not cancelled. Such a session is never listed as an item of its own; it is shown inside its practice.

- **Coach Calendar** (`CoachCalendarViewModel`, `CalendarDaySection`, phone and wide):
  - Week chips: no separate water chip for a session that belongs to a practice.
  - Month dot counts (`MonthFillGridView`) count the practice only.
  - Day list: no "Water · …" card; the practice's card gains a **boats line** (the existing `boatsLine` text, e.g.
    "4 boats · 13 rowers · Not sent") that opens the water session (`.waterSession(id)`).
  - A land workout timed inside a practice is likewise not its own card on the day list: the practice card gains a
    line with the workout's title that opens it. (Chips already hide it.)
- **Rower Calendar** (`RowerCalendarViewModel`, `RowerDayCard`, wide `RowerCalendarRules`): no separate water row or
  chip. The practice row keeps opening the practice page as today; under it sits **its own tappable line** (my call,
  like the coach's boats line) with the rower's seat ("You're at stroke in W1 four") or "Boats planned" when they
  aren't in a boat, which opens the rower's water session view. The row stops being one single button so the two
  taps don't nest. `count(on:)` follows the same rule; the wide layout's default detail is the practice.
- **Share-week picture** (`ShareCardRules`): no separate "Water" row; the practice's row adds **"Boats planned"** and
  the water session's meet time if it has one ("Boats planned · meet 06:15"). Not the coach's sent/not-sent counts,
  since the picture goes to the whole group (my call).
- **Web week** (`web/src/week/weekService.ts`, `buildWeek.ts`): fetch `practice_id`; fold the session into its
  practice the same way as workouts (`buildWeek.ts:89`); the practice row carries the rower's **own seat** as the web
  shows it today (`waterDetail`), or "Boats planned" when they aren't in a boat (my call: the same as the app).
- **Unchanged:** the Feed boat card (it's about your seat today, not a calendar item), `boat_seat` alerts and their
  text, `save_water_session` / `send_water_session`, races' boats, and water sessions made with + on their own (no
  practice): those still show as their own items.
- **Plan boats** keeps opening the practice's existing water session if there is one (`BoatService.session(forPractice:)`),
  so a practice never gets a second one from this button.

## Constraints

- CLAUDE.md rules: tokens only, monospaced digits, UK English, grouped rows (decision 97/99), no gradients, helper
  text with `.guidance()`, small view structs (`ScreenStackDepthTests`), one type per file.
- `CalendarService.members()` must also select `gender` and `category`; `ClubMember` decodes them optionally, so
  old data still loads.
- Every change keeps working on the iPhone Duo (wide) and the folded phone.

## Left to the builder (marked as my calls)

- **Rowers with no gender:** shown in a fifth group, "Not set", in `Ink.secondary` with no colour dot, after the
  four groups. (My call; the canvas has no such rower. `category` is never empty: `not null default 'novice'`.)
- **A practice with more than one water session** (older data): all of them fold into it, one boats line each.
  (My call.)
- **Many practices in a week:** columns share the width; past 9 practices the tick grid scrolls sideways with the
  name column pinned. (My call.)
- **Order inside a group:** by name, as the lists are today. (My call.)
- **Water session whose practice is cancelled or outside the range:** shown on its own, as today. (My call, from the
  anti-goal.)
- Exact file split of the new views and the fold helpers, and tests.

## Testing

Unit tests for the grouping (rower → group, "Not set"), the Available-only list, and each fold rule (coach chips,
counts and day list; rower calendar; share card; web `buildWeek`). A phone checklist
`docs/testing/whos-available-by-group.md`. Docs: decision 123 in `docs/design/v2-decisions.md`, CLAUDE.md current
focus.
