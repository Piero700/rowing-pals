# Web review, Phase 3: rowers on /go, and planning a week quicker (decision 133)

Date: 2026-12-15. Status: **approved by the user, 2026-12-15**. Follows decision 130 (Phase 2). Source: sections C7 and C8 of
`docs/reviews/2026-12-15-web-review/`. The user's go-ahead: "Start Phase 3".

## Why

A rower without an iPhone can answer this week and next, and nothing more: no announcements, no race six weeks away, no way
to say "only the first hour". A coach rebuilds nearly the same week by hand every week.

**Success:** an Android rower sees today's announcement, answers a race six weeks ahead, and adds a note to Available. A
coach sets up next week from last week in two clicks plus edits.

**Non-goals:** the Android home-screen icon, the Account page and answers kept offline (done in Phase 1); Every week for erg
sessions, which have no series (Copy last week covers them); the Netlify badge.

**Anti-goals:** a rower learning why someone else can't come; a half-copied week; anyone counted as coming on a day they
never answered for; alerts for new sessions (decision 131).

## The user's decisions (2026-12-15)

1. **Moving a session to another day clears its answers and asks again**, from the website or the iPhone. A new time on the
   same day keeps them.
2. **Rowers on /go see how many are coming and their names.** For those who can't, only the number. Reasons and notes are
   for coaches.
3. **The note on Available is on the website and the iPhone**, for rowers to write and coaches to read.
4. **Every week on an existing session makes the new weeks with the same plan.** No boats or answers.

## Approaches

| Approach | Trade-off | |
|---|---|---|
| **New database functions that copy, move or repeat in one go** | One more SQL file to run. All of it happens or none of it does | **Chosen** |
| The website calls today's functions once per session | No SQL for copying, but a lost connection leaves half a week, and the notes and names need SQL anyway | Rejected |

## Part 1. The database

One file, `docs/migrations/2026-12-15-web-phase-3.sql`, safe to run twice, added to `MIGRATIONS`. Run on staging before
part 2 goes live.

- `respond_practice`, `respond_event` and `coach_respond_practice` keep the note with Available or Yes as well as with Can't.
- **Who is coming:** for sessions that are for the caller, the number coming, the number who can't, and the names of those
  coming. Never a reason, a note, or the name of someone who can't. Someone blocked either way is counted but not named.
- **Asking again:** when a session that hasn't started moves to another local day, its answers go, including those a coach
  gave. A session with a register keeps everything. This covers the iPhone, boats and erg sessions, which all move the same row.
- **Copy:** chosen sessions from one week to the week after, at the same local time across a clock change.
- **Move:** one session to a day, or it and the rest of its series by the same number of days.
- **Repeat:** the weeks after an existing session, as one series with it.
- Copy, move and repeat are for the club's coaches only, and each is all or nothing.

## Part 2. Rowers: /go and the iPhone

- **Announcements:** the newest at the top of the week; click it to read it all. **2 more** opens the rest. Those for a squad
  show only to that squad. If they can't be read, the week still shows.
- **Coming up:** under the week, races after next week that ask **Can you race?**, soonest first, with Yes and No.
- **A note:** Available stays one click. Once chosen, **Add a note** appears under it, with "Only coaches see this." The
  same for Yes to a race. Changing the answer clears the note. It is kept offline like the answer.
- **Who's coming:** "11 coming · 2 can't" under each session; click it for the names. Not on races or cancelled sessions.
- **iPhone:** the Reason box also shows for Available, named **Note (optional)**, on a session and a race.
- **Coaches read the note** beside the name wherever a reason shows now: who's coming, Who's available, the register, race
  answers and choosing a crew, on the website and the iPhone.

## Part 3. Coaches: This week

**Copy last week**, in the Add menu and on a week with nothing in it. It copies the week before the one on show.
- A list to tick first, with **Copy 5 sessions** at the foot. Nothing is made before that.
- Copied: outings, erg sessions and gym sessions, with their times, place, squads and plan.
- Not copied: answers, registers, notes, scores, boats, races, announcements and cancelled sessions.
- Unticked to begin with: one already in that week (same time and name, as with a weekly series), and a test day. One whose
  new time has passed can't be ticked.
- Nobody is alerted. Copies are separate sessions, not a series.

**Moving a session**
- Drag its card to another day on the week, with a mouse, or by holding with a finger. **Move to…** on the session does the
  same at every size and from the keyboard.
- It always asks first and says what will happen: "Move to Thu 17 Dec? 9 rowers have answered. They'll be asked again." If
  boats are published it says so; they move with the session and keep their crews, for the coach to check.
- A session in a series asks **This one only** or **This and the rest**.
- The time stays. Sessions that have started, or have a register, don't move. Races are moved in their own form.

**Every week** can be switched on for an existing outing or gym session, with **Until**. One already in a series is unchanged.

## Left to the builder

File layout, names, tokens and test layout, following the code as it is. Every new setting gets loading, empty, error and
offline states. 44 px targets for a finger, "click" never "tap", no gradients, decision 128's look. If the SQL hasn't been
run, the pages work as they do today and the new parts stay hidden.

## Checks

Unit tests first, the whole suite, then a browser check with made-up data at 375, 820, 1024, 1280 and 1920 px, light and dark,
mouse and finger. Database tests: no reason or can't-name reaches a rower; a rower can't read a session that isn't theirs or
copy, move or repeat; another day clears answers and a new time doesn't; a register stops a move; copying across a clock
change; a failure part-way leaves nothing. iPhone: simulator build, tests and screenshots. Independent review of each part
before it goes live. Checklist: `docs/testing/web-review-phase-3.md`.

Going live: planned as two updates, part 2 and part 3; built to go live in **one** (15 of the month's 1,000 credits).
