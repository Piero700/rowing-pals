# Coach web app, dense New version: test checklist

Decision 126 in `docs/design/v2-decisions.md`. Spec `docs/superpowers/specs/2026-12-14-coach-web-dense-design.md`,
plan `docs/superpowers/plans/2026-12-14-coach-web-dense.md`. Approved mockup `docs/design/coach-web-dense-mockup.html`.

The **New version** of the coach web app now looks like a desk tool, in the style of Linear: smaller text (Inter, 13 px),
shorter rows (32 px), a quiet side bar, a header row and a toolbar row on every page, and the filter as small chips.
Nothing new was added to what the pages do, and no migration is needed. The **Old version** and the rower page
(`/go`) are unchanged. No iPhone is needed. Everything here runs in a browser on a laptop against the **staging** data.

**What you need**

- A laptop with Chrome or Safari.
- Your coach account (Piero), signed in at https://rowingpals.com/coach/ (the slash at the end), after this work is merged
  and Netlify has built it.
- An iPad is optional (section 15).

## How to switch New / Old and Colours A / B

1. Open https://rowingpals.com/coach/ and sign in.
2. At the **bottom of the side bar** (the left column) find **New version**. Click it so it is **on**.
   - [ ] A small pill beside it reads **New**. Click it off: the pill reads **Old**. Click it on again.
3. Directly under it find **Colours** with two buttons, **A** and **B**. They only show in the New version.
   - [ ] Click **A**: cool blue-greys (the app's own colours). Click **B**: warmer greys, like Linear's. The whole page
     changes at once and stays that way when you reload.
4. To compare on one page, open two browser tabs. Add `?colours=a` to the end of the address in the first and `?colours=b`
   in the second, for example `https://rowingpals.com/coach/calendar?version=new&colours=b`.
5. **Making the window a different width.** Drag the corner of the browser window to make it narrower or wider. For exact
   widths in Chrome: press Cmd+Option+I, click the small phone and tablet icon (top left of the panel), pick
   **Responsive**, and type the width in the first box at the top of the page. Use **1280**, **1920** and **900**. Close
   the panel when you want the real window back.

**What to look for on every page** (the same list each time, so it is written once here):

- **Spacing.** Gaps between things look even. Nothing touches the thing next to it.
- **Rows.** Rows in a list or table look the same height. None is taller or squashed.
- **One blue button.** The page header has at most **one** filled blue button. Everything else is plain text or an outline.
- **Hints.** A grey hint under a button or field is clear of it, with a small gap.
- **No sideways scrolling** at 1280 or 1920, and nothing cut off.

## Before you start

1. Turn the New version on and pick Colours **A**. Do the sections with A, then do the colour check in section 12 for B.

| Section | What | Minutes |
|---|---|---|
| 1 | The side bar and the page shape | 10 |
| 2 | Needs you | 10 |
| 3 | Calendar | 15 |
| 4 | Rowers | 15 |
| 5 | Boats and crewing | 15 |
| 6 | Workouts and results | 10 |
| 7 | Notepad and Announcements | 10 |
| 8 | Club | 15 |
| 9 | Challenges and Profile | 10 |
| 10 | The remaining pages | 10 |
| 11 | Narrow window | 15 |
| 12 | Colours B | 10 |
| 13 | Light mode | 10 |
| 14 | The Old version and the rower page unchanged | 10 |
| 15 | iPad (optional) | 5 |
| 16 | Keep or drop | 10 |

## 1. The side bar and the page shape

Window about 1920 wide, New version on, Colours A.

1. Look at the side bar on the left.
   - [ ] It is quiet: small text, short rows (smaller than in the Old version), your club's name at the top, and a
     small grey **Club** label (normal case, not capitals) above Announcements, Notepad and Club.
   - [ ] The page you are on is highlighted. Hover over another row and it lightens.
2. Click **Calendar**, then **Rowers**, then **Club**.
   - [ ] Every page has the same shape: a header row at the top with the page's name (and its one blue button, if it has
     one), then a toolbar row under it, then the content.
   - [ ] The content sits in a panel inset a little from the window edge, with a thin edge.
3. Look at the text on any page.
   - [ ] It is smaller than before and the typeface looks like Inter (clean, even). Numbers line up in columns.

## 2. Needs you

1. Click **Needs you**. Its header holds **Add** (filled blue) and **Share week** (quiet).
   - [ ] **Add** is the only filled blue button.
   - [ ] The Coach and Squad filters are small chips, not tall boxes. They do not touch the list below.
   - [ ] Rows are even. Each row's dates and the **Hide until tomorrow** link sit clear of the text.
2. Click a chip to change the filter.
   - [ ] The list changes and the chip looks picked.

## 3. Calendar

1. Click **Calendar**.
   - [ ] After the title **Calendar** the header shows a faint **/ Week of** and the week's first day (for example
     "/ Week of 14 Dec"). Click **Month**: it reads the month, for example "/ December 2026". Click **Week** again.
   - [ ] One toolbar row holds the Coach and Squad chips, the **Week** and **Month** tabs, and the **‹ This week ›**
     arrows (**Previous week**, **This week**, **Next week**). The arrows show in **Week** view only; in Month they are not there. Nothing wraps onto a second line at 1920 or at 1280.
   - [ ] **Week** and **Month** are a joined pair with a thin track round them, and the two halves **do not touch** each other.
   - [ ] The chips do not touch the content under the toolbar. If a line "Pick the squads you coach in Club → Squads"
     shows, it sits on its own line **under** the toolbar; the arrows stay at the right end of the toolbar row.
2. Click **Month**, then **Week** again, then the **‹** and **›** arrows.
   - [ ] Each works as before; the page does not jump in height. The breadcrumb follows the week you move to.
3. Click a day or a practice to open it.
   - [ ] It opens in a narrow column on the right. Its rows (Place, Squad, Plan and so on) are even, label left and value right.
4. Click **Share week**.
   - [ ] The button's text stays on **one line** (it does not wrap).
   - [ ] The dialog opens over the **New** Calendar (not the Old one behind it).
5. Close the dialog. Click **Add** (the one blue button).
   - [ ] It is the only filled blue button in the page header.
   - [ ] The menu items are even rows. The practice form's hints sit clear of the buttons and fields.

## 4. Rowers

1. Click **Rowers**.
   - [ ] A table with 32 px rows, sticky column headings, the chips filter above it.
2. Click a column heading.
   - [ ] It sorts, and the arrow shows which way.
3. Make the window narrower until **Answered next week** and **Side** disappear, then narrower still until **Group** goes
   (the table decides by its own width, so it happens at different window widths depending on whether a rower is open).
   - [ ] Those columns drop out in that order and nothing else breaks.
   - [ ] A long name ends in "…". Hover over it and the full name shows.
4. Click a rower.
   - [ ] They open in a narrow column on the right, and the header reads **Rowers / ** their name. The tabs (Overview, Training, Tests, Notes) are even and do not touch.
   - [ ] The predictions line says what it is from, as before.

## 5. Boats and crewing

1. Click **Boats**.
   - [ ] The boats list and the open boat's crewing page sit side by side. Rows are 32 px.
   - [ ] The header reads **Boats / ** the open boat's name (or the open session's title when you open a session).
2. Open a boat on a wide window (1920).
   - [ ] **Two** filled blue buttons show at once: **+ New water session** in the list header and **Save boat** in the
     crewing form. (This is the one place there are two. See the keep-or-drop list.)
3. Look at the boat drawing.
   - [ ] It is drawn as before. An eight still scrolls sideways inside its own strip, not the whole page.
4. Open a **water session** (from + New water session, or an existing one).
   - [ ] **Save session** and **Send** (it reads "Send to N rowers") are quiet text buttons here. There is no filled blue button on this page.
5. Hints under **Boat type** and **Rigging**.
   - [ ] They are clear of their buttons.

## 6. Workouts and results

1. Click **Workouts**, then a workout.
   - [ ] List on the left, the workout in a narrow column on the right.
   - [ ] The header reads **Workouts / ** the open workout's title.
2. Open a workout's **results**.
   - [ ] They show as a narrow column of rows, label left and value right. The one-line summary that used to sit above
     them is gone in the New version.
   - [ ] The action buttons and a long target line wrap inside that column and do not run off the edge.
3. Click **Share workout**.
   - [ ] The dialog opens and its button text stays on one line.

## 7. Notepad and Announcements

1. Click **Notepad**, then a session.
   - [ ] Even rows, one filled blue button at most, hints clear of fields.
2. Click **Announcements**, then **New announcement**.
   - [ ] The form says who will be notified before **Save**. Its rows are even.
   - [ ] The list may be empty on staging. If so the empty state reads clearly. (Not checked live: see "Not checked live" after section 15.)

## 8. Club

1. Click **Club**.
   - [ ] A quiet **section index** (Details, Squads, Members and roles, Season, Tests and challenges) sits as a column on the **left** of the page, at every width (it no longer jumps above
     the cards when the window is narrower than 1200).
2. Click a section in the index.
   - [ ] The page scrolls to it and the **highlighted** section is the one you clicked (it does not flick to another one
     as you scroll).
   - [ ] The header reads **Club / ** the section you clicked (for example "Club / Squads").
3. Look at Squads and Members and roles.
   - [ ] Rows are even. Any **delete** or **remove** row is **red** (not white).
4. Under **Squads** click a squad's row.
   - [ ] The **Edit squad** form opens and its hints and buttons do not touch.
5. Close it. Under **Members and roles** click **Invite a rower**.
   - [ ] The form's hints and buttons do not touch. Close it, then look at the rows under **Invited · N** (if any): even.

## 9. Challenges and Profile

1. Click **Club**, find **Tests and challenges**, and open a challenge from it if your club has one.
   - [ ] Rows even, one filled blue button at most.
2. Click **your name at the bottom of the side bar** (that is Profile).
   - [ ] **Edit profile** and **Account** read as two cards.
   - [ ] **Save** is a **filled blue button at the foot** of the page. Until you change something it is **dimmed** (paler,
     and the pointer stays an arrow over it); hovering it does not change it.
3. Change the display name by one letter, click **Save**, then change it back and save again.
   - [ ] It saves as before.

## 10. The remaining pages

Open each and use "What to look for on every page" at the top. **Compare** and **Club overview** are in the side bar. The
others are reached like this:

- **Who's available** and **Attendance**: header links on **Calendar**.
- **Register**: **Calendar**, click a practice, then **Take the register** in its panel.
- **Season**: a section of **Club**.
- **Races**: a section on the **Who's available** page.

- [ ] Compare's table spans the window and its rows are even.
- [ ] Who's available groups sit side by side when there is room.
- [ ] None of them has a stray tall row, a touching hint, or a second filled blue button in its header.

## 11. Narrow window

1. Make the browser window **narrower than about 1000 px** (drag the right edge of the window to the left, or use 900 in
   the width box).
2. Look at the side bar.
   - [ ] It shrinks to a thin **icon column**, and an **Open menu** button shows at the top of that icon column.
   - [ ] Hover over an icon: its name shows.
3. Click **Open menu**.
   - [ ] The full side bar opens over the page, with your club's name at the top and the small **Club** label above
     Announcements.
   - [ ] Click a page in it: the page changes and the menu **closes**.
   - [ ] Open the menu again and press **Esc**: it closes, and the **Open menu** button is focused again (press Space
     and the menu opens). You can still reach the page behind it.
4. Click **Rowers**, then a rower.
   - [ ] The rower opens **over the list** with a **Back** button, not beside it.
   - [ ] Click **Back**: you return to the list where you were.
5. Do the same on **Workouts** and **Boats**.
   - [ ] Each opens its detail with a Back button and nothing is cut off.
6. Click **Calendar**.
   - [ ] The toolbar may wrap, but the chips, tabs and arrows still do not touch each other.
   - [ ] At about **800** wide the header row (Calendar / Week of …, and its buttons) stays on **one line**; a long
     breadcrumb ends in "…" instead.
7. Make the window wide again.
   - [ ] The full side bar comes back and the panels sit side by side again.

## 12. Colours B

Click **B** under Colours (see the top). Look at Needs you, Calendar, Rowers and Club.

- [ ] Text is easy to read everywhere, grey text as well. Nothing looks washed out or too dark to read.
- [ ] The blue button, the picked chip and the highlighted side bar row are still easy to tell apart from the rest.
- [ ] The warm greys look steady: no page has a patch that is a different grey from the rest of the panel.
- [ ] Say which you prefer, A or B, in the keep-or-drop list.

## 13. Light mode

Set your computer to **light** appearance (macOS: Apple menu, System Settings, Appearance, Light). Reload the coach app. Do
this with **A** first, then **B**.

- [ ] Every page reads clearly: dark text on a light ground, grey text still readable.
- [ ] Chips, tabs, the blue button, and the red delete rows are all easy to see.
- [ ] Row edges and the panel edge are visible but light.

Put your computer back to its usual appearance after.

## 14. The Old version and the rower page unchanged

1. Click **New version** off.
   - [ ] The pill reads **Old**. Click through Calendar, Rowers, Boats, Workouts, Club and your name at the bottom of the side bar (Profile): they look as they did
     before this work (big title, tall rows, tall buttons). Nothing from the dense look has leaked in.
   - [ ] The word "tap" is still used in the Old version where it was.
2. Open https://rowingpals.com/go in a new tab.
   - [ ] It looks as before, with its own typeface. It is not in Inter and has no Colours switch.

## 15. iPad (optional)

On an iPad, open https://rowingpals.com/coach/ with the New version on.

- [ ] In portrait the side bar is the thin icon column and **Open menu** works. A tapped list item opens with **Back**.
- [ ] In landscape the pages sit side by side. Buttons are easy to tap (at least 24 px, even where they look small).

## Not checked live

Staging has no data for these, so they were not looked at in a real browser. Please look if your club has any:

- The **Announcements** list.
- A **challenge's own page**.
- An **erg event's own page**.

## Known, separate (not part of this work)

- A rare crash on the **Boats crewing** page ("React error #185", from the sideways boat strip). If you see a blank page
  there, reload and tell me what you clicked. It is a separate fix and has not been asked for yet.

## 16. Keep or drop?

Write **keep** or **drop** beside each. Anything you don't mention I will keep.

**The look**
- [ ] The **dense New version** as a whole (Inter, 13 px, 32 px rows, quiet side bar).
- [ ] **Palette A or B** (say which; the loser and the switch are removed in a later task).
- [ ] The **chips filter** (Coach and Squad as small chips).
- [ ] The **narrow side bar** (icon column with Open menu) and panels with Back under 1024 px.

**Things built beyond the brief, or judgement calls**
- [ ] Calendar: the **Share week dialog opens over the New Calendar** (it used to show the Old Calendar behind it).
- [ ] Calendar: the Coach and Squad chips, Week and Month tabs and ‹ This week › arrows are **one toolbar row**.
- [ ] Rowers table: in narrower windows the **least useful columns hide** (Answered and Side first, then Group), whether
  or not a rower is open, and **long names end in "…"** with the full name on hover.
- [ ] Boats: with a boat open on a wide window, **two filled blue buttons** show at once (+ New water session and Save boat).
- [ ] Boats: the Water session page has **no filled button** (Save session and Send are quiet).
- [ ] Workouts: a workout's results open as a **narrow column of label-and-value rows**, and the one-line summary is gone.
- [ ] Profile: **Save is a filled blue button at the foot** of the page.
- [ ] Club: the section index is a **quiet left column at every width**, and the highlighted section **follows the link
  you clicked**, not where you have scrolled.
- [ ] **Wording**: in the New version "tap" became "click", and sentences about what a rower does on their phone say "open".
- [ ] Red **delete rows are red again** in the dense look (a fix along the way, not a feature).
- [ ] **Narrow windows under 1024 px**: the 48 px icon side bar with **Open menu**, and a page's detail opening over the
  list with a **Back** button.

**Built from the spec during the final review**
- [ ] The **header breadcrumb**: a faint "/ …" after the page title naming what is open (Calendar: the week or the month;
  Rowers: the rower; Workouts: the workout; Boats: the boat or session; Club: the section you clicked). None on Needs you,
  Compare, Club overview, Announcements or Profile.
- [ ] Profile: a **disabled Save is dimmed** (until something changes), instead of looking like a live blue button.
