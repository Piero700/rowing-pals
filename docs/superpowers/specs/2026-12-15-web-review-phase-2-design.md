# Web review, Phase 2: one page per session (decision 130)

Date: 2026-12-15. Status: **approved by the user, 2026-12-15**, with decision 4 below. Follows decision 129 (Phase 1). Source: section C1–C6 and W-21
of `docs/reviews/2026-12-15-web-review/`. The user's go-ahead: "start phase 2".

> **Changed by decision 131 (2026-12-15):** a new session no longer alerts anyone, whatever this spec says about alerts on creation.
> See `2026-12-15-attendance-crews-cox-design.md`.

## Why

The review's three blockers are structural. The home page doesn't show the week. Boats live apart from the session they
belong to. Scores typed in the Notepad count for nothing. A coach visits four or five pages to run one day.

**Success:** from sign-in, without a click, a coach sees what is on each day, how many can come, which outings have no
boats and which registers are missing. They open one session and do everything for it there.

**Anti-goals:** a look that departs from decision 128 (dense, cool greys) or the app's tokens; any change to the iPhone
app's code; losing or overwriting data a rower or coach entered; half-finished pages going live; simplified boat drawings.

## The user's decisions (2026-12-15)

1. **Every water session becomes an outing rowers are asked about**, made on the web or the iPhone. Future ones that
   exist are converted without alerts. Race boats stay with their race.
2. **An erg session has a switch, "Ask rowers if they can come", on by default.**
3. **A note about a rower is read by every coach in the club and never by the rower.**
4. **The newest test time is the rower's current level, even when it is slower than the one before, but a slower time is
   never a new PB.** (User's words: "a slower test time should replace a better one as that is what your current level is at,
   but it should not count as a new pb".)

## Approaches

| Approach | Trade-off | |
|---|---|---|
| **The existing `practices` row is the session; boats, erg plan, register and notes hang off it** | Answers, registers, reminders and the iPhone already work on practices, so nothing is copied. Needs links for water and erg | **Chosen**: the user's decisions 1 and 2 follow from it |
| A new `sessions_v2` table over all kinds | Cleanest on paper, but the iPhone wouldn't see it and every answer would need copying | Rejected |
| Group the items on the web only, no database change | No SQL, but an outing without a practice would still have no answers or register | Rejected by decision 1 |

Delivery: **seven parts, each tested and merged on its own**, in the order below.

## Facts that shape it

- `practices.kind` is `practice`, `weights` or `mixed`. The iPhone reads an unknown kind as `practice`, and
  `set_practice_plan` refuses others. So what a session *is* goes in a **new column**, never a new kind.
- `save_water_session` already links a water session to a practice at the same time. The iPhone draws a linked one
  inside its practice (`PracticeFold`), and one whose practice is cancelled on its own.
- `coach_set_declared_best` replaces a rower's entered time even with a slower one, which is what decision 4 wants, but **the
  faster time is then gone**. It has to be kept somewhere to stay the PB.
- The iPhone reads announcements straight from the table, so a read policy limits a squad's notice with no app change.
- The app has no phone numbers: Remind opens WhatsApp. "Reminded" therefore means "a coach opened the reminder".

## Part 1. The database (one file, run on staging before the rest goes live)

`docs/migrations/2026-12-15-web-phase-2.sql`, safe to run twice, added to `MIGRATIONS` in
`scripts/build-production-sql.sh`. Coaches write only through functions that check `is_club_coach`.

| Change | What it does |
|---|---|
| `practices.activity` (null, `water`, `erg`) | What a session is. A trigger sets it when a plain practice is saved with the iPhone's own titles "Water" or "Erg", and future ones are filled in the same way. Anything else stays null |
| `practices.title` up to 80 characters | Water sessions allow 80; at today's 40 a long title would make the save fail |
| `coach_workouts.practice_id` (null, unique, on delete set null) | The practice that asks for an erg session's answers. See rule 4 |
| `practices.made_by_water` | Marks an outing the database made for a water session. Only these follow it |
| `save_water_session` (both signatures) | See rules 1 and 2 |
| `delete_water_session`, `cancel_practice` | See rule 3 |
| `save_outing(...)` | Creates or edits an outing and its water session together: title, place, meet at, plan, times, squads, reminder, weekly repeat, this one or the rest |
| `save_erg_session(...)` | Creates or edits an erg session with the ask switch. See rules 4 and 5 |
| `coach_respond_practice(practice, user, answer, reason)` and `attendance_responses.answered_by` | A coach answers for a rower, until the start, as the rower can. A later answer by the rower clears `answered_by` |
| `practice_reminders(practice_id, user_id, by, at)` | Written by `log_reminder` when Remind is used |
| `follow_up_done(club_id, item_key, done_by, done_at)` | ✓ on a Needs doing line, shared by all coaches. It stores the line's facts beside today's key, so a changed line comes back and its Assign to… is kept |
| `session_notes(practice_id, text, updated_by, updated_at)` | Notes on an outing or gym session; erg sessions keep `coach_notepads.notes`. A save names the version it started from. If another coach saved since, nothing is overwritten: the page shows both texts to merge |
| `rower_notes(id, club_id, rower_id, author_id, practice_id, workout_id, text, created_at, updated_at)` | Read policy: the club's coaches, **except the rower the note is about**, so a coach who also rows never sees notes on themselves. Edit and delete: the author, or an owner or co-owner |
| `entered_test_history(id, user_id, distance_key, distance_m, time_ms, set_on, entered_by, workout_id, created_at)` | Every entered test time a coach saves, and the one it replaced. Coaches of the club and the rower can read it |
| `record_test_times(workout, rows)`, and `coach_set_declared_best` changed the same way | The newest time by date becomes the rower's entered time (board, predictions, 2k now), faster or slower. The old one goes to the history first. A time dated before the current one goes only to the history. Returns, per rower, whether it is a PB |
| `announcement_squads` and `post_announcement` / `update_announcement` with squads | A stored `audience` (`club` or `squads`) decides, never the lack of rows. If its last squad is deleted, only coaches still see it. Read policy: its squads' members, the club's coaches and managers. Alerts go to the same people. The old signatures stay for the iPhone, and an edit from it keeps the squads |

**Rules that keep things together**

1. **Saving a water session** with no race uses the outing it is linked to; else an open practice at that time, as today, but not
   an erg or gym one; else a new outing. One already linked to a **cancelled** practice never gets a new outing, nor does one
   that has ended.
2. **Only an outing made by its water session follows it** (title, meeting place and times; its squads stay as the coach set them). An ordinary
   practice that boats happen to be linked to is never rewritten. Rowers hear "changed" only when the time moves.
3. **Cancelling an outing, on the web or the iPhone,** removes its water sessions and crews, so nothing cancelled looks live.
   The web says so first; saved crews stay. **Deleting a water session** cancels its outing only if it made it, no other
   water session uses it, it hasn't started and it has no register. Rowers are told only if someone had answered.
4. **An erg session that asks** needs a start time and a length (90 minutes unless changed), and is for the club or squads. For named
   rowers the switch is hidden. It sends one alert, the erg one. A change or deletion on the iPhone carries to its
   practice by trigger; changing that practice's time moves the erg session.
5. **Turning the switch off** is possible until the start. It removes the practice silently: the session is still on, so
   nobody gets a "cancelled" alert. If anyone has answered, the page says how many answers go. On again starts afresh.

**Conversion.** Every future water session with no race and **no practice link at all** gets an outing, made by direct insert: no
alert, and **reminder off**, because the two-hour reminder is an alert too. Ones planned from a cancelled
practice, and past ones, are left alone. The file first lists what it will convert, so the user can look before running it. Boats left
behind by a deleted race can't be told apart from ordinary ones, and this list is where they'd show.

Rowers asked about more sessions will see "answered every session" drop until they answer. That is true, not a fault.

## Part 2. This week (the home)

- `/` shows **seven day columns** at 1200 px and wider, and the day list below that. `/calendar` opens the same page. Tabs:
  **Week · Month**. Month is today's month view.
- A card: time, kind and title, squads, a bar of who can come (amber under half), ✓ ✕ ?, and one state: no boats, 1 of 2
  boats published, boats published, plan set, register not taken, register taken, asks who can race.
- Clicking a card opens its session beside the board at 1200 px and wider, where the board becomes the day list; as a page below that.
- Toolbar: squad filter, ‹ Today ›, Who's available, Share week, + Add. Each day has its own **+**, which adds to that day.
- Below: **Needs doing** (two thirds) and **Squad · last 4 weeks** (one third): attendance, erg km, 2k trend with how many
  rowers it covers.
- Needs doing covers the shown week and the next one. Lines about one thing are grouped ("9 rowers haven't answered for next
  week", which opens to names). Each has its one action, ✓ and, with two or more coaches, Assign to… **Undo** brings a ✓
  back. The side bar's number is this count under the current filter.
- Club overview goes. Its register, attendance and Remind all are here; its group table is the squad filter in Rowers.

**Side bar:** This week · Rowers · Boats · Sessions & results · Announcements · Club · Profile. Old addresses redirect.
Attendance is reached from Rowers; challenges and club test days from Club.

## Part 3. The Add menu

Two groups. **Session:** Outing, Erg session, Gym session. **Event:** Race, Other event. A gym session has a Weights /
Circuits choice, which are today's two kinds. Announcement, Challenge and Club test day keep their own New buttons.
A session that is none of these (a land talk, yoga) is **Other event**; existing plain sessions open and edit as before.

## Part 4. The session page

`/session/:practiceId`, and `/session/erg/:workoutId` for an erg session that doesn't ask. Header: kind, title, day, time,
squads, place, Edit, Cancel.

| Tab | Outing | Erg, asks | Erg, doesn't ask | Gym | Old plain session |
|---|---|---|---|---|---|
| Who's coming | ✓ | ✓ | | ✓ | ✓ |
| Boats | ✓ | | | | if it has some |
| Register | ✓ | ✓ | | ✓ | ✓ |
| Results | | ✓ | ✓ | | if an erg session is inside |
| Notes | ✓ | ✓ | ✓ | ✓ | ✓ |

- **Who's coming:** everyone invited, by category, with ✓ ✕ ?, their reason, **Change**, "set by Pat" and "reminded Tue
  18:02". Beside it: available, can't, no answer, coxes available, and the boats so far. Change stops at the start.
- **Register:** today's register, with Save always in view.
- **Notes:** one shared note for the session, plus notes about rowers. Typing **@** and choosing a rower **copies** that
  paragraph to their notes when it is saved. The copy is then its own note, and the page says so. The page says "Only coaches can read this".
- Opens on Who's coming before the start and on Register afterwards; a session without those opens on Results.
- The register, practice, water session and results pages become these tabs; old links redirect.
- A race keeps its own page, with its boats on it.

## Part 5. Crewing

- The realistic race-graphic boat on blue water (decision 113), enlarged. **Seats are buttons on the hull**, at least 44 px
  with a finger; names sit on tags joined to their seat. The rows of seat buttons under the water go. On a narrow
  screen an eight scrolls sideways.
- Click a seat, then a name; or drag between seats, with today's hold and scroll rules.
- The list shows **everyone invited**: Available (fits first, then 2k), No answer, Can't (folded, with reasons), already in a
  boat. Hide can't; sort by best fit, 2k, name or side. A rower who hasn't answered can be seated and shows **?** on their
  seat. One who said Can't can't be.
- A new boat's type follows the number available in the session's squads and not yet in a boat: 9 or more with a cox 8+; 5 or
  more with a cox 4+; 4 or more 4x if most scull, else 4−; 2 or more 2x; otherwise 1x. The coach can change it.
- **Publish 2 crews to 9 rowers.** A boat says Not published, Published, or Changed since published.
- **Save as crew**, and **Use** on a saved crew beside the list, with today's checks.
- Boats in the side bar keeps Outings and Saved crews; a boat opens in its outing.

## Part 6. Results

- The Notepad and the results page become one table: rowers down, reps across, then average. **Splits / vs target**, erg
  order, Share results. Each cell shows whether it came from a post or was typed; a post wins over a typed number.
- The typing bar stays fixed under the table and keeps the Notepad's keys, limits and Sat out. The Notepad's extra text
  and tables stay, under the results.
- **Counts as their 2k.** On a test-day session each typed time has a switch, on by default, with one for everybody. A
  distance test needs a **time**, a timed test (4, 30 or 60 minutes) needs **metres**; never a split. **Nothing goes on a board until the coach clicks Save test times**, which first lists who will
  change: "Jack 6:28, was 6:31: new PB" and "Sam 6:40, was 6:35: current level, PB stays 6:35".
- **PB** is the best of everything the rower has: entered times, the history and photographed results. PB history shows the
  slower test too, without the PB mark. A photographed result is separate and is never touched.
- Standard tests only. A club's own test has no entered board, so the switch isn't shown.
- **Sessions & results** lists erg and gym sessions: Coming up and Past, with squad average, against target, and who
  noted. A rower filter replaces the Notebook's pages. The side bar's Notepad goes.

## Part 7. Rowers, and announcements to a squad

- Compare goes into Rowers. Header: filter by squad and category, 4 weeks · This term · Your dates, Columns, Export CSV.
- Columns: Rower, Side, 2k now with its ±, 8-week line, 2k trend, Attended (n of m · %), Erg km, Answered. Each heading
  carries its period. The header row stays in view.
- Chart under the table: predicted 2k in minutes and seconds, faster up, labelled axes, a point a week, verified tests as
  diamonds. Ticked rowers add lines: up to six named at the end, then a legend. Volume bars get a km axis.
- The scatter chart goes. Piece-by-piece comparison is in Results. Crew a boat and Message them stay for ticked rowers.
- A rower's **Notes** tab: coaches' notes and typed scores together, newest first, and a box to add a note.
- **Export CSV** holds what the table shows, made in the browser. Coaches' notes are never in it.
- A new announcement asks **Who for**: whole club or squads, and the summary before posting counts them.

## Left to the builder

File layout, names, tokens and test layout, following the code as it is. Every number has one function behind it: the
board, session page and share picture use the same counts. Every new setting gets loading, empty, error and offline states.

## Calls made after the reviewer's check (for the user to see)

The iPhone's own Your bests shows the current entered time, so it can show the slower one; the web shows both. Rules 1 to 5; the coach who rows; both texts kept when two coaches write notes at once; a deleted squad's notice hidden rather than
shown to all; titles up to 80 characters; timed tests by metres.

## Not in this phase

/go additions (announcements, coming up, notes on Available, how many are coming), copy last week, drag to another day,
"every week" when editing: Phase 3. No iPhone change. No work on the Netlify badge.

## Checks

Each part: unit tests first, the whole suite, then a browser check with made-up data at 375, 820, 1024, 1280 and 1920 px,
light and dark, mouse and finger. The migration is run twice on a throwaway local Postgres, with tests for: no alert on
conversion; an iPhone-style save makes one outing; moving or deleting keeps the pair together, from either side; switching Ask off alerts nobody; a deleted squad's notice stays
hidden; a coach who rows can't read notes on themselves; two coaches' notes are never overwritten; a rower can't read notes about
them; a slower test time becomes the current one and the faster one stays the PB; a squad's announcement is hidden from others. Checklist:
`docs/testing/web-review-phase-2.md`, one section per part.

**Accept:** Wednesday's outing is checked, crewed, registered and noted without leaving its page. A fresh eight takes 14
clicks or fewer. Twelve 2k times typed are on the 2k board as Entered, a slower one is the rower's current level, and their PB is unchanged. A note typed for Jack
shows on Jack's page and not on Jack's phone. No chart lacks numbers on its axes.
