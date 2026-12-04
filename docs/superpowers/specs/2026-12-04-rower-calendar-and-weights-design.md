# Rower Calendar month view, weights and mixed sessions — design (4 Dec 2026)

Built together on branch `t52-calendar-weights` (from `main`).

- **Decision 114 · The rower's Calendar is a month with your week opened** (user, 2026-12-04: "make the calendar
  tab better … we don't have a calendar view for the rower … see your upcoming sessions and can click on them";
  "maybe … a custom one where the week that you are on is expanded"; "I like idea 1").
- **Decision 115 · Weights and mixed sessions** (user, 2026-12-04: "add weight training sessions to the list of
  sessions that a coach can create"; chose *Exercise plan*, *Both menus*, approach A "a weights practice"; then
  "should also make mixed sessions for things such as circuits, for example a 20 minute erg then weights and repeating").

## Why

Rowers only see this week or next as a list, so they can't look further ahead or see the shape of their month. The
user wants a real calendar where the week you're in is opened up so what's coming reads at a glance, and every
session opens with a tap. Coaches already set gym sessions as practices titled "Weights" or "Circuits" with no plan
in them; rowers should see what they'll be doing (lifts, and in a circuit the erg pieces between them, round after
round) and still say if they can come.

## Goals

- Rower Calendar = canvas board **"Rower Calendar idea 1 · Month with your week opened"** (`RowerCalendarIdea1.dc.html`),
  built in full.
- Coaches create a **Weights session** and a **Mixed session** from **+ New** and from **Calendar → Add to a day**.
  Both have a plan: exercises (name, sets × reps or seconds, load, note); a mixed session also has erg pieces
  (a time or a distance, optional rate, note) in any order, and **Rounds** (repeat the whole plan). Rowers see the
  plan and answer Available / Can't like any practice.

## Non-goals and anti-goals

- **No logging lifts or circuit results.** Rowers don't record what they lifted or the circuit's erg pieces through
  this (decision 54: only erg sessions from a monitor photo are logged; a rower may still post an erg photo as now).
  Weights and mixed sessions never count towards volume, PBs, rankings or predictions by themselves.
- No change to the coach Calendar's layout here (coach versions come next).
- Failure even if it works: a rower can't tell at a glance what's on this week; anything answerable in the Calendar
  today (practices, races, reasons) stops being answerable; a new colour or a gradient appears.

## Approaches considered

Weights/mixed: **A. a practice with a plan — chosen by the user.** `practices` gets a `kind`, a `plan` list and
`rounds`, so times, place, squads, weekly series, Available / Can't, register, attendance totals, reminders and both
calendars come for free. B (a `coach_workouts` workout: no answers/register/repeats, fights erg-only logging) and
C (a new table duplicating practices) were rejected.

Calendar: the user chose idea 1 of five canvas versions (month + agenda, week timeline, next-up + weeks, answer on
the grid were the others).

## Decision 114 · Rower Calendar

`RowerCalendarView`, replacing the This week / Next week list, top to bottom:

1. **Header** "Calendar" (unchanged).
2. **"Say which sessions you can make"** banner as today, counting open practices of **this week and next**
   ("3 of 8 answered", progress, "Available for the other 5"). Hidden when nothing is open.
3. **Month card** (one grouped card): month name with ‹ › arrows; **Today** button when away from today's week;
   weekday initials in the club's week order.
   - Weeks are rows; **one week is open** — by default today's; tapping a day in another week opens that week
     (animated; the old one closes) and selects the day.
   - **Open week:** each day a column — number on top (today ringed in brand, selected filled), then up to three
     **chips**: start time, kind icon (erg/land, water, weights, mixed, race) and answer mark (Available tick
     `Accent.success`, Can't cross `System.error`, unanswered hollow faint ring); a race chip is rank gold and reads
     "Race"; "+1" for more; "Rest" on an empty day; past days quieter with Attended / Missed.
   - **Other weeks:** day numbers with up to three dots (brand for sessions, rank gold for races).
   - Days outside the month are faint and move the month when tapped.
   - Helper line `.guidance()`: the key and "Weeks start on Monday. Tap a week to open it."
4. **The selected day** card ("Today · Thu 3 Dec", "Tomorrow · …"): practices (any kind) with Available / Can't and
   the Can't reason, set workouts ("Workout: … · From your coach"), water sessions you're crewed in, races with Can
   you race? Yes / No — the same rows and actions as today, each opening its screen. "Nothing on" when empty.
5. **Races and events** card as today.

Data: load the visible grid (up to 6 weeks) when the month changes, using the existing service calls over a date
range. Pull to refresh, tab reselect and change notifications keep working. Local calendar days, club week start.

## Decision 115 · Weights and mixed sessions

**Database** — `docs/migrations/2026-12-04-weights-mixed-sessions.sql`, added to `MIGRATIONS` in
`scripts/build-production-sql.sh` and to `docs/schema.sql`:

```sql
alter table practices add column if not exists kind text not null default 'practice'
  check (kind in ('practice', 'weights', 'mixed'));
alter table practices add column if not exists plan jsonb not null default '[]'::jsonb
  check (jsonb_typeof(plan) = 'array' and jsonb_array_length(plan) <= 30);
alter table practices add column if not exists rounds int not null default 1 check (rounds between 1 and 20);
```

Plan items, in order:
- Exercise: `{ "type": "exercise", "name": 1–40 chars, "sets": 1–20, "reps": 1–100, "unit": "reps" | "seconds",
  "load": { "kind": "kg" | "percent" | "bodyweight", "value": number | null } | null, "note": ≤ 120 | null }`
- Erg piece (mixed only): `{ "type": "erg", "measure": "time" | "distance", "value": ms or metres, "rate": 14–50 | null,
  "note": ≤ 120 | null }`. Times are typed with `DurationTextField` (decisions 53, 56).

Existing practice policies, series saving, cancelling and notifications apply unchanged. The app decodes the new
columns with `decodeIfPresent`, so it works before the migration runs; saving a weights or mixed session before then
shows the normal save error.

**Creating:**
- **+ New** sheet, after Water session: **Weights session** — "In the gym: a time and place, and the exercises with
  sets, reps and loads. Rowers say if they can come." **Mixed session** — "Circuits: erg pieces and exercises in
  order, repeated for a number of rounds. Rowers say if they can come." Both open the editor for today.
- **Calendar → Add to a day**: the same two options after Practice, for that day.
- Editor = the practice editor in that mode ("New weights session" / "New mixed session"): What (prefilled
  "Weights" / "Circuits", editable), Place, Date/Starts/Ends, Every week/Until, Squads, Remind rowers, plus a
  **Plan** card: one row per item ("Back squat" · "4 × 6 · 70%"; "Erg" · "20:00 · rate 20"), tap to edit, swipe to
  delete, drag to reorder, and `CardLinkRow`s "Add exercise" and, in a mixed session, "Add erg piece". A mixed
  session has a **Rounds** stepper row (1–20) under the plan. Adding/editing opens a sheet with Save top right:
  exercise — Name (chips: Back squat, Deadlift, Bench pull, Power clean, Leg press, Lunges, Core), Sets, Reps,
  Reps/Seconds, Load (kg · % of max · Bodyweight · None) with a number field, Note; erg piece — Time / Distance,
  the value, Rate (optional), Note.
- "Weights" and "Circuits" leave the ordinary practice's title chips (they have their own options now).
- A series edit offers "this one / the rest of the series" as practices do; the plan goes with it.

**Showing:**
- Rower's practice screen (`RowerPracticeView`): a **Plan** card when the plan isn't empty — a mixed session's
  heading reads "3 rounds of"; each row name left, detail right, note under it.
- Coach Calendar day list and rower Calendar: a **dumbbell** icon for weights and mixed (new `RPIcon.dumbbell`,
  added via `docs/design/tools/rp_icons.py`, never by hand) and "Weights · 5 exercises" / "Circuits · 3 rounds".
- Register, Who's available and attendance totals unchanged (they count as practices).

## Constraints

Tokens only in views; tabular/monospaced numerals; no gradients; grouped rows; helper text `.guidance()`; swipe
back on every screen; no force-unwraps; one type per file; `@Observable`; small `View` structs (700 KB stack test);
never hand-edit `project.pbxproj`; UK English, "rate" and "split".

## Left to the builder

Exact chip sizes and the open week's height; animation curve; 6-week months; tests: grid date maths with Monday and
Sunday starts, which week opens, plan JSON round trip, detail text ("4 × 6 · 70%", "3 × 45 s · Bodyweight",
"20:00 · rate 20", "2,000 m").

## After building

Canvas: Rower · Calendar tab becomes idea 1, plus boards for the weights/mixed editor and the rower's plan;
`docs/design/v2-decisions.md` (114, 115); CLAUDE.md current focus; phone checklist
`docs/testing/rower-calendar-and-weights.md`. The migration must be run on staging before these can be saved there.
