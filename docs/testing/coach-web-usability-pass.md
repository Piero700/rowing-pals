# Coach web app usability pass (New version vs Old version): test checklist

Decision 125 in `docs/design/v2-decisions.md`. Spec `docs/superpowers/specs/2026-12-14-coach-web-usability-pass-design.md`,
plan `docs/superpowers/plans/2026-12-14-coach-web-usability-pass.md`.

The coach web app now has two versions on the same address and the same data. **Old version** is exactly what you tested
on 2026-12-14. **New version** is the usability pass. You flip between them with the **New version** switch at the foot of
the side bar. No iPhone is needed. Everything here runs in a browser on a laptop or an iPad against the **staging** data.

**What you need**

- A laptop with Chrome or Safari, and an iPad if you have one.
- Your coach account (Piero), signed in at https://rowingpals.com/coach/ (the slash at the end).
- A second account in the same club that is **not** a coach (a rower), for the lines that say "as the rower". Optional.
- A club with at least two squads and two coaches (or an owner who can make a second member a coach) for sections 10 and 11.

## How to turn the New version on, and compare

1. Open https://rowingpals.com/coach/ and sign in.
2. At the **bottom of the side bar** (the left column) find **New version**. Click it so it is **on**.
   - [ ] A small pill beside it reads **New**. Click it off again: the pill reads **Old**.
3. To see one page both ways at once, open two browser tabs. In the first add `?version=old` to the end of the address; in
   the second add `?version=new`, for example `https://rowingpals.com/coach/calendar?version=new`. Each tab keeps its
   choice while you move around in it.
4. **Checking widths.** In Chrome press Cmd+Option+I, click the small phone and tablet icon (top left of the panel), pick
   **Responsive**, and type the width in the first box at the top of the page. Use **1280**, **1920** and **2560**. For the
   iPad use **iPad Air** in the list (or **820** wide), or a real iPad. Close the panel when you want the real window back.

In every section below, "at 1280, 1920 and 2560 and on an iPad" means: look at the page at each of those widths and tick
once nothing overflows sideways, nothing is cut off, and there are no big empty bands.

## Before you start

1. Run the migration (section 0). Sections 10 and 11 need it.
2. Turn the New version on (above).

| Section | What | Minutes |
|---|---|---|
| 0 | Run the migration on staging | 10 |
| 1 | Wide layout and the side panel | 15 |
| 2 | Numbers say what they count | 10 |
| 3 | Calendar: week agenda and Month | 15 |
| 4 | Calendar: who's coming | 15 |
| 5 | Who is notified, before you save | 15 |
| 6 | Needs you | 15 |
| 7 | Rowers table | 10 |
| 8 | Rower tabs and explained predictions | 15 |
| 9 | Club page | 15 |
| 10 | Coaches and squads | 15 |
| 11 | Assigned follow-ups and filters | 15 |
| 12 | Club overview | 15 |
| 13 | Smaller fixes | 15 |
| 14 | The remaining pages use the window | 15 |
| 15 | Keep or drop | 10 |

## 0. Run the migration on staging (do this first)

**Done on staging, 2026-12-14** (the user ran it and it worked). The steps stay here for production.

This adds two tables and three functions that remember which coaches look after which squads, and which Needs you lines are
handed to which coach. It changes no existing data. It is safe to run twice. Without it the New version still opens, but
**Coaches** on a squad and **Assign to…** say the database update is needed.

1. Open https://supabase.com/dashboard in your browser and click the **staging** project (reference `gdcgqesjzmbctyafdutn`;
   the one the phone and rowingpals.com use, not production).
2. In the left column click **SQL Editor**, then click **New query** (top left).
3. Open the file `docs/migrations/2026-12-14-squad-coaches-and-follow-ups.sql` in your editor, select **all** of it
   (Cmd+A), copy it (Cmd+C), click in the empty query box in Supabase and paste (Cmd+V). Check the first line begins
   `-- Squad coaches and assigned follow-ups`.
4. Click **Run** (bottom right of the query box, or Cmd+Return).
   - [ ] The result panel says **Success. No rows returned**. (Anything in red is a failure: stop and send me a screenshot.)
5. Click **Run** a second time.
   - [ ] It says **Success. No rows returned** again.
6. **Check it worked.** Click **New query**, paste this, and click **Run**. It only reads.

```sql
select count(*) from squad_coaches;
```

   - [ ] It shows a table with one column and the number **0** (or more). No red error. A red "relation does not exist"
     means step 4 did not run: do it again.

## 1. Wide layout and the side panel

Turn **New version** on.

1. Open **Calendar**, then **Rowers**, **Needs you** and **Club**, one after another, with the window about 1920 wide.
   - [ ] Content runs the whole window less the side bar, not squeezed to the left. Old version for comparison: switch it
     off and see the pages cap at a narrow column.
2. On **Rowers** click a rower. At 1920 the rower opens in a panel **on the right**.
   - [ ] The list or table keeps growing; the panel stays a fixed width.
3. Make the window under **1200** wide (or use 1024 in the width box).
   - [ ] The panel drops **under** the list.
4. Make it under **900** wide (or 820, the iPad).
   - [ ] Clicking a rower covers the page with the rower and a **Back** button; focus moves into it.
   - [ ] **Escape** closes it. So does the browser's back button. Focus goes back to the row you clicked.
5. Open an editor (Calendar → Add → Practice).
   - [ ] The form stays a readable column in the middle, not stretched across the window.

Compare with Old: the same pages at 1920 are narrow and left-aligned.

**Sizes:** 1280, 1920, 2560 and an iPad.

## 2. Numbers say what they count

New version on. Look at Rowers, Compare, Workouts, Notepad and Needs you.

1. Find a percentage (attendance).
   - [ ] It shows its parts, for example "82% · 9 of 11 since 1 Dec".
2. Find a distance total.
   - [ ] It names its period, for example "last 4 weeks".
3. Find a place where nothing has been recorded yet.
   - [ ] It says why ("No sessions yet", "Not recorded"), not a blank. A real zero shows **0**.
   - [ ] The only dash anywhere is the long one "—", meaning "doesn't apply". There is never a short "–" for a missing value.
4. [ ] A group with a single practice says "1 practice", never "1 practices". A week with nothing says "Nothing on".
5. [ ] You never see NaN, Infinity or an empty cell.

Compare with Old: the same pages show bare numbers and blanks.

**Sizes:** 1280, 1920, 2560 and an iPad.

## 3. Calendar: this week as an agenda, and Month

1. Click **Calendar** with New version on.
   - [ ] It opens on **this week** as seven rows, one per day, each session on one line: time, kind, title, the numbers that can
     come, can't and not answered, the groups SM SW NM NW, and boats. Today is marked.
2. Click **Previous week**, **This week**, **Next week**.
   - [ ] The week moves; **This week** returns.
3. Click **Month**.
   - [ ] The month appears with each session written out in its day. Click **Week** to come back. Close the tab and reopen:
     it remembers your choice.
4. [ ] The **Add** menu, **Who's available**, **Attendance**, **Share week**, announcements and challenges are all still there.
5. [ ] Events that don't ask (a land session) show no availability counts.

Compare with Old: the old Calendar opens on the month.

**Sizes:** 1280, 1920, 2560 and an iPad.

## 4. Calendar: who's coming

1. On the week agenda click a session.
   - [ ] The panel shows the plan, **Edit**, **Take the register**, and four group columns listing each rower with a tick,
     cross or question mark, a **COX** tag for a cox, and the reason if one was given.
   - [ ] On a water session the boats and their crews are listed.
2. Open the Calendar with nothing clicked (at 1920).
   - [ ] The panel already shows the **next session** from now.
3. If some have not answered:
   - [ ] "N not answered" appears with **Remind the N**. Click it: it opens your usual reminder. Check the names don't include
     "Unknown".
4. A rower with no group set.
   - [ ] They appear under **Not set**, not dropped.

Compare with Old: the old Calendar shows who is available on a separate page.

**Sizes:** 1280, 1920, 2560 and an iPad (the panel covers the page under 900 wide).

## 5. Who is notified, before you save

1. Calendar → **Add** → **Practice**. Choose some groups.
   - [ ] A line above **Save**, always visible, reads for example "Notifies 14 rowers (SM, SW) · Tue 15 Dec 06:30".
2. Make it repeat weekly until a date.
   - [ ] The line adds "every Tuesday until 31 Mar (16 practices)".
3. Turn the notify switch **off**.
   - [ ] It says "No one is notified".
4. Edit a practice that repeats, and cancel one.
   - [ ] The choice box says how many practices change, and how many rowers hear about it. **A cancel always says it notifies**,
     whatever the Remind switch says.
5. Open **Announcements** → new announcement.
   - [ ] It shows the same kind of line with the rowers it will reach.
6. [ ] It never says "Notifies 0 rowers".

Compare with Old: the old editors show no summary, and only new practices show a count.

**Sizes:** 1280, 1920, 2560 and an iPad.

## 6. Needs you

1. Open **Needs you** with New version on.
   - [ ] Each line says **when** (the session or date it is about, for example "Tue 15 Dec 06:30 water") and **how old**
     ("since Sun" or "today"). Its fix button is still the main action.
2. Click **Hide until tomorrow** on a line. Hover it first.
   - [ ] The tooltip says it hides the line on this browser until tomorrow and doesn't fix it. The line goes; it is back tomorrow
     or when you clear this browser's data.
3. [ ] The next-week card and the totals still show.
4. [ ] With a coach or squad filter on (section 11), a line "Showing: …" says what you are seeing.

Compare with Old: the old tick has no label, no date, and no "since".

**Sizes:** 1280, 1920, 2560 and an iPad.

## 7. Rowers as a table

1. Open **Rowers** with New version on.
   - [ ] A table: name, group, side, predicted 2k, change, attendance, erg km, answered.
2. Click each column heading.
   - [ ] It sorts, and sorts back the other way on a second click. **Not set** goes last both ways.
3. Find a rower with no data.
   - [ ] The cell says why ("No erg pieces", "Not recorded"), and a cox's predicted 2k shows "—".
4. Click a row.
   - [ ] The rower opens in the panel (full page under 900 wide); the row stays marked.

Compare with Old: the old page is a list with the rower beside it.

**Sizes:** 1280, 1920, 2560 and an iPad.

## 8. Rower tabs and explained predictions

1. Open a rower. Look at the row of tabs.
   - [ ] **Overview**, **Training**, **Tests**, **Notes**. Click each: the address changes, for example `/rowers/<id>/tests`.
2. Open `https://rowingpals.com/coach/rowers/<that id>/tests?version=new` in a **new tab**.
   - [ ] It opens on the Tests tab in the New version.
3. On Overview find the predicted 2k.
   - [ ] Beside it is a line like "From 6 pieces in the last 30 days · High confidence". A weak band says "rough guess".
   - [ ] Open the explanation: it lists the pieces behind it, each linking to its post or test.
4. [ ] A rower with no pieces in the last 30 days says "No erg pieces in the last 30 days".
5. Open **Compare** and the improvement detail.
   - [ ] It lists the pieces behind the prediction too.

Compare with Old: the old rower page is one long page and predictions have no source.

**Sizes:** 1280, 1920, 2560 and an iPad.

## 9. Club page

1. Open **Club** with New version on.
   - [ ] A section index: Details, Squads, Members and roles, Season, Tests and challenges. Click each: the page jumps.
2. At 1920 and 2560.
   - [ ] The cards sit in two columns.
3. Scroll to the bottom.
   - [ ] **Owner only** is last, under its own heading in a card with a red edge: verification, hand over ownership, delete club.
     Each still asks before it does anything and says the consequence in one line.
4. [ ] As a coach who is not the owner, **Owner only** is not offered.
5. If you hand over ownership on a throwaway club: [ ] Members and Details refresh at once, and an open **Edit club** keeps what you typed.

Compare with Old: the old page is one column with owner actions mixed in.

**Sizes:** 1280, 1920, 2560 and an iPad.

## 10. Coaches and squads

Needs section 0 done.

1. **Club** → **Squads** → open a squad.
   - [ ] A **Coaches** list of the club's coaches to tick.
2. Tick one coach and save.
   - [ ] Saved; reopening shows them ticked. The Club page's squads list shows the coach.
3. Make someone stop being a coach, then open the squad.
   - [ ] They no longer appear to tick, and saving still works.
4. Before the migration (only if you test this on purpose): [ ] it says the latest database update is needed, never a blank page.

**Sizes:** 1280, 1920 and an iPad.

## 11. Filters and assigned follow-ups

Needs section 0 done.

1. **Needs you**, **Calendar**, **Rowers** and **Club overview** each show **Coach** and **Squad** boxes in the header.
   - [ ] **Coach** offers All, Me and each coach by name. **Squad** offers All and each squad.
2. Pick **Coach: Me** in a club where you coach no squads.
   - [ ] Everything shows, plus "Pick the squads you coach in Club → Squads". Never an empty page.
3. Make yourself the coach of one squad (section 10), then pick **Coach: Me**.
   - [ ] Only that squad's rowers and practices show. The totals on Needs you follow the filter.
4. As owner or co-owner on a Needs you line: **Assign to…** a coach.
   - [ ] The line shows "Assigned to <name>". **Unassign** removes it.
5. Sign in as the assigned coach (or choose Coach: <their name>).
   - [ ] It is at the top of their Needs you, and they can **Clear** it. It stops showing when its cause is fixed.
6. A line assigned to a person who is no longer a coach.
   - [ ] "Assigned to <name> (no longer a coach)", and it can be reassigned.

Compare with Old: none of this exists in the old version.

**Sizes:** 1280, 1920 and an iPad.

## 12. Club overview

1. With New version on, click **Club overview** in the side bar (just under Needs you). Switch to Old: the item is gone.
2. At 1920.
   - [ ] Four cards in two columns: **Sessions planned and crewed**, **Who's coming**, **Records up to date**, **Who needs attention**.
   - [ ] Each says its period (next 7 days, last 7 days) and each number opens the page behind it.
3. In **Who's coming**, click **Remind** beside a squad.
   - [ ] It opens the reminder for that squad's unanswered rowers.
4. In **Who needs attention** click a squad or coach row.
   - [ ] Needs you opens already filtered to it.
5. [ ] A rower with no gender or category is counted under **Not set**, never dropped.
6. [ ] A workout nobody checked in for is not counted toward "workouts with results from everyone who came".
7. [ ] As a coach (not owner) it starts on **Coach: Me** once squads have coaches, otherwise All.

**Sizes:** 1280, 1920, 2560 and an iPad.

## 13. Smaller fixes

1. **Notepad**: open a session with no scores.
   - [ ] It says "No scores yet for this session" with **Add scores**. Check on the notebook's other views too.
2. **Workouts**: a "Not yet" chip.
   - [ ] Clicking it goes to that rower's entry.
3. **Hints**: find a one-line hint under a specialist word (rigging, boat type).
   - [ ] It is there now and goes after 7 days of use. (To test sooner, ask me to bring the date forward.)
4. **A failed page**: turn off Wi-Fi, then open a page.
   - [ ] It says what failed, with **Try again**, and the side bar stays.
5. **Icons**: hover over each icon-only button.
   - [ ] Every one has a name and a tooltip, and all icons are one weight and size.
6. [ ] The side bar, narrowed, shows tooltips on its icons.

**Sizes:** 1280, 1920, 2560 and an iPad.

## 14. The remaining pages use the window

New version on, 1920 wide, then 1280 and 2560.

1. **Workouts**: list on the left at a comfortable width, the opened workout beside it.
2. **Announcements**, **Boats**: the same.
3. **Compare**: the table spans the window.
4. **Who's available**: groups sit side by side when there is room.
5. **Attendance**, **Register**, **Notepad**: use the window.
6. **Profile**: from 1200 wide, **Edit profile** and **Account** side by side as two cards. Under 1200, one column.
7. Switch to **Old** on each: [ ] nothing about them has changed.

**Sizes:** 1280, 1920, 2560 and an iPad.

## 15. Keep or drop?

Write **keep** or **drop** beside each. Anything you don't mention I will keep. When you have chosen, a later task deletes the loser.

**The four new features and the layout**
- [ ] The **New version** layout itself (whole window, side panel).
- [ ] **Club overview** page.
- [ ] **Rower tabs** (Overview, Training, Tests, Notes).
- [ ] **Coach filters and assignments** (squad coaches, Assign to…).
- [ ] **Explained predictions** (what each prediction is from, and its list of pieces).
- [ ] **Hints** under specialist words, hiding after 7 days.

**Extras built beyond the brief**
- [ ] A **Remind** link per squad on the Club overview.
- [ ] **"Showing: …"** on Needs you, saying what the filter is showing.
- [ ] **Side bar tooltips** when the side bar is narrow.
- [ ] A **detail line** on load errors (LoadError) saying what failed.
- [ ] **Add scores** as a button in an empty Notepad session.
- [ ] **Not set** shown last in the Rowers table both ways; a whole-row click opens a rower.
- [ ] Assigned-to-you lines **stay visible** under other coach filters.
- [ ] Compare lists the **pieces** behind a prediction with "On <date>:".
- [ ] "No check-ins yet" for workouts nobody checked in for.
- [ ] A **Boats** bucket on the overview's sessions card.
