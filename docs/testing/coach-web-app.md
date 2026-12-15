# Coach web app (rowingpals.com/coach): test checklist

> **Changed since (decision 130, 2026-12-15):** Needs you, Club overview and Calendar are now one page, **This week**, and the side
> bar is shorter. Use section 3 of `web-review-phase-2.md` for those. The steps below that name them describe the older pages.

Decision 124 in `docs/design/v2-decisions.md`. Spec `docs/superpowers/specs/2026-12-13-coach-web-app-design.md`, plan
`docs/superpowers/plans/2026-12-13-coach-web-app.md`.

You asked for everything to be built and then tested once, so this is **one file with a section per phase**. Each phase
has its section here. Section 0 is the setup (Redirect URL, signing in) and Phase 0's checks. Everything is built, so nothing below is a "comes later" page. No iPhone is
needed: everything here runs in a browser on a laptop or an iPad. The data is the **staging** data, the same as the
phone.

**Changed since by decision 129 (2026-12-15).** Where the two disagree, `docs/testing/web-review-phase-1.md` wins: the home is
**This week** (not Needs you), practices are sessions, workouts are erg sessions, water sessions are outings, and the ✓ /
**Done today** / **Undo** steps are gone, so skip them.

**What you need**

- A laptop with Chrome or Safari, and an iPad if you have one.
- A **coach** account (a member of a club who is a coach), and a second account that is **not** a coach but is in a
  club (a rower). Your own **Piero** account can be the coach, and a second account the rower.
- One account that is the **owner** of a club but is **not** marked as a coach (for the "make myself a coach" check). If
  you don't have one, skip that check and say so.
- One brand-new account (no club) for the "create a club" check. Use a new email address.
- Google sign-in on the account you want to try it with.

## Before you start

Do these once, in this order. Nothing in the sections below works until the first two are done.

1. **Allow the coach address to sign in** (section 0.1, about 3 minutes). Without it, signing in shows "redirect URL not allowed".
2. **Run the 3.0 migration on staging** (section 3.0, about 5 minutes): `docs/migrations/2026-12-14-coach-entered-bests.sql`. Without it,
   **Add a test score** (3.7) fails and the iPhone's **Entered by your coach** line can't appear. Bests typed in on the iPhone itself
   still save without it. It is safe to run twice.
3. **Which logins to use.**
   - **Coach:** your own Piero account (or any account that is a coach in a staging club). Use it for almost everything.
   - **Rower:** a second account that is in the same club and is **not** a coach. Use it for the "does the rower see it" lines and in
     section 6.
   - **Owner who is not a coach** and **a brand-new account with no club:** only for 0.5, 0.6 and section 6, step 1.
   - **A throwaway account:** only for 5.4 step 7 (Delete account). Never your own.
4. **The `/go` link (5.5)** needs the rower page and the coach page on the same site, which they are on rowingpals.com.
5. **Your own iPhone is optional.** Lines marked "on the iPhone" are cross-checks: skip them if you have none and say so.

**Roughly how long each section takes** (laptop, one sitting each):

| Section | What | Minutes |
|---|---|---|
| 0 | Setup, sign-in, side bar | 20 |
| 1 | Needs you, Calendar, editors, register, Share week | 60 to 75 |
| 2 | Boats and crewing (2.6 on an iPad) | 40 |
| 3 | Rowers, Compare, test scores (3.0 migration first) | 50 |
| 4 | Workouts, results, notepad | 50 |
| 5 | Announcements, members, club, erg events, profile (5.4 step 7 only on a throwaway) | 70 |
| 5.5 | Opening it from `/go` | 5 |
| 6 | A whole week with no iPhone | 60 to 90 |

## Everything added beyond the iPhone: keep or drop?

This is every "keep or drop?" question from all the sections in one place, so you can answer in one go. Each section still lists its own
next to the steps. Write **keep** or **drop** beside each (anything you don't mention I will keep).

**Boats (section 2)**
- A **New water session** button in the Boats tab's header.
- **Delete boat** and the session's boat delete **ask first**.
- **Give the boat a name.** under the disabled **Save boat**; the label **Any colour** in the colour picker.

**Compare (section 3)**
- The **Set workout** column: one workout for everyone, each rower's result the true average split (total time over total distance
  of the reps they rowed), with **2 of 3** when only some reps were rowed (sorted after full results). It is also a chart measure.
- Dots **coloured by group** (the approved board), not by squad.
- **Over time** and **Pieces** under the chart; the **Left off** line; **Counted to today**; a blue ring on ticked dots; the default order is by name.
- **Message them on WhatsApp** under the table; Needs you's **See pieces** opens Compare at Pieces.

**Rowers and test scores (section 3)**
- **PB history** and the read-only **post view** on a rower's page.
- **Add a test score** for a club test with no standard test says it is not on a test board and to delete the old score to replace it.

**Workouts, results and notepad (section 4)**
- A red **Delete** button on each workout card and on the workout's page (the iPhone swipes or deletes from the page).
- **Share workout** as a page button; the share box also has **Download picture** and **Copy picture**.
- A rower's row on the results page opens their page; **Try again** on failed loads; **Working out targets…**.
- **Return** does **Next** in the notepad bar; **Erg order** is tap a rower then tap a place; **Notepad** in the side bar opens the Notebook;
  the notepad reloads when you return to the tab; **‹ Workouts** and **‹ Notebook** back links; the words about scanning say "in the iPhone app".

**Announcements, members, club (section 5)**
- An **Announcement**, a **Challenge** and an **Erg event** row in the Calendar's **Add** menu (the iPhone has them in its "+" sheet).
- Announcements has its own side-bar page; **Try again**; ended announcements are paler; a card you have open has a blue edge.
- The Club page's **Members** is a read-only list with **Leave club** for plain members and coaches; **You are the owner of** line; **Verified club**
  in the invite search; invite search lists people before you type and re-reads when you return to the tab; **Copy** copies the invitation wording;
  a red line shows when the browser will not let the page copy; the **Squads** button on Rowers is text; **Cancel** and **Escape** close the member, squad and invite boxes.
- Club page lists challenges and club tests; **Club details** shows to every coach; **Edit club** is one box with the name in it;
  a challenge opens as a page with **Back**; **Distance: fastest time ranks first** lines under each club test.
- **New erg event** beside **New challenge** on the Club page; an event's page with **Back** (opened cold, **Back** goes to the Club page); browser-clock 24-hour times; two iPhone dashes
  became colons; the card **Row your 2k and post it** says "Post it from the Rowing Pals app as usual." and keeps showing after seven days.
- Metres always shown as metres (the iPhone follows its metres/km setting); splits never shown as watts.

**Profile (section 5)**
- **Club** as a read-only row; the photo is checked for type and size before it is read (no on-device photo check on the web).
- **No Helper text switch** on the web (it is stored on each iPhone, not in your account). If you want a shared setting, it needs a
  profile column and a small iPhone change: say so.
- No **Leave club**, **Switch to rowing**, **Squads** or **Attendance totals** rows on the web profile.

**/go (section 5.5)**
- **Question: should rowingpals.com/coach be hidden from Google? Answer yes or no.** Yes adds a noindex tag and a `robots.txt` line.
- The **Coach tools** link on `/go` is a plain link to `/coach/` shown only to coaches; nothing else links to the coach app.

## Not on the web

These are in the iPhone app only. Tell me if any should come to the web.

- **Scanning** a monitor photo, and the camera buttons: the notepad, **Post** and the Log tab all stay on the iPhone.
- **Alerts settings** (Settings → Notifications): the web sends the alerts the iPhone would send, but you set which you receive on the iPhone.
- **The Helper text switch** (see above): not on the web.
- **Member profiles for non-rowers:** a person asking to join, a person invited, or a coach who doesn't row shows as a plain name; only members
  who row open their Rowers page.
- **Live updates:** the iPhone updates as things change; the web re-reads when you return to the tab, or when you reload.
- **The metres/km switch:** the web always shows metres.
- **The first-run tour**, the Feed, Log, Rankings tab and the rower's own Calendar: rowers use the iPhone or `/go`.

## 0. Setup, then Phase 0

### 0.1 Allow the coach address to sign in (do this first)

Sign-in fails with "redirect URL not allowed" until this is done. It is also written, with the production step, in
`docs/production/web-launch.md`.

1. Open https://supabase.com/dashboard and click the **staging** project.
2. In the left bar click **Authentication**, then **URL Configuration**.
3. Under **Redirect URLs** click **Add URL**, type `https://rowingpals.com/coach/` (with the slash at the end) and click
   **Save URL**.
4. Click **Save changes** at the bottom of the page. Leave **Site URL** as it is, and leave `https://rowingpals.com/go/`
   in the list.
5. **Only for local development** (not needed to test on rowingpals.com): click **Add URL** again, type
   `http://localhost:5173/coach/`, click **Save URL**, then **Save changes**. 5173 is Vite's default port for
   `npm run dev:coach`; if Vite prints another port when it starts, add that one instead.

### 0.2 Open the page

1. On the laptop open https://rowingpals.com/coach/ (the slash at the end).
   - [ ] You see **Sign in**, with **Email or username**, a password box, **Sign in** and **Continue with Google**.
2. Open https://rowingpals.com/coach/anything.
   - [ ] It shows the same screen, not an error page.
3. Open https://rowingpals.com/go/.
   - [ ] The rower page still works exactly as before, and has no link to the coach page.

### 0.3 Sign in three ways (coach account)

Between each one click **Log out** on your Profile page, or use a private (incognito) window.

1. Type the coach's **email** and password, click **Sign in**.
   - [ ] You land on the coach pages with the side bar on the left (section 0.7).
2. In a fresh private window type the coach's **username** (not the email) and the password, click **Sign in**.
   - [ ] Same result.
3. In a fresh private window click **Continue with Google** and choose the Google account that belongs to the coach.
   - [ ] You come back to `https://rowingpals.com/coach/` signed in, not to `/go/` and not to an error.
4. Type a wrong password.
   - [ ] A red message appears under the button and you stay on the sign-in screen.

### 0.4 A member who is not a coach

1. Sign in as the **rower** (in a club, not a coach).
   - [ ] The page says **The coach pages are for your club's coaches.**
   - [ ] Under it: **Ask your club's owner to make you a coach.**
   - [ ] There is no **Make me a coach** button.
2. Click **Go to the rower page**.
   - [ ] It opens `/go/`.

### 0.5 An owner who is not a coach

1. Sign in as the club **owner** who isn't marked as a coach.
   - [ ] The page says **The coach pages are for your club's coaches.** and has a **Make me a coach** button.
2. Click **Make me a coach**.
   - [ ] The coach pages open (the side bar). Reload the page: you stay in.
   - [ ] On the iPhone (or in the app) the same account now has the coach tabs. (Skip if no phone is to hand.)

### 0.6 A new account creates a club

1. Click **Create account** on the sign-in screen and make an account with a new email. Confirm the email if asked.
2. Sign in. Fill in the username and birth date screens if they appear.
   - [ ] You see the club screen with **Create a club** (and the option to join one).
3. Click **Create a club**.
   - [ ] The form has **Club name**, **Location**, **Who can join**, **Club focus**, **Description** and **I coach this club**.
   - [ ] **Create** is greyed out until the club name is filled in.
4. Type a club name, leave **I coach this club** ticked, click **Create**.
   - [ ] The coach pages open, and the side bar's top says **Coach · ** and your club's name.
5. Try it again, but click **Back** instead of **Create**.
   - [ ] You return to the club screen without making a club.

### 0.7 The side bar: laptop, and iPad both ways

1. On the laptop, with the window wide (1,024 pixels or more across):
   - [ ] The side bar on the left shows **Rowing Pals** and **Coach · (club name)**, then icons with names: **Needs you**,
     **Calendar**, **Boats**, **Workouts**, **Rowers**, **Compare**, then a gap, then **Announcements**, **Notepad**,
     **Club**, and your name (**Profile**) at the foot.
   - [ ] The item you are on is tinted blue. Click each one: the title at the top changes to match, and the address
     in the bar changes (`/coach/calendar` and so on). Every one opens its real page (the checks for each are in the sections below).
2. Drag the window narrower than 1,024 pixels.
   - [ ] The side bar shrinks to icons only; the names are gone but each icon still works and is tinted when picked.
3. On the iPad held **sideways** (landscape):
   - [ ] The side bar shows icons with names, as on the laptop.
4. On the iPad held **upright** (portrait):
   - [ ] The side bar is icons only. Tap each one: it opens the right page and every icon is easy to hit (nothing is
     tiny or needs a hover).
5. Rotate the iPad back and forth on one page.
   - [ ] The page stays where it was; you are not sent back to the start.

### 0.8 Reload and the back button

1. On **Boats**, reload the browser.
   - [ ] You are still signed in and still on **Boats**.
2. Click **Calendar**, then the browser's **Back** button.
   - [ ] You return to **Boats**.

## 1. Phase 1: the week (Needs you, Calendar, editors, Who's available, register, Attendance, Season, races and events, Share week)

**Before you start**

- Sign in at https://rowingpals.com/coach/ as the **coach** (section 0.3). Have the **rower** signed in on an iPhone
  (the app, the rower's own Calendar) so each change can be checked there. Without an iPhone, do every web step and
  skip the lines marked **iPhone**; say which you skipped.
- Use a club that has at least: four or more rowers across two groups (for example senior men and novice women), one
  rower who is a cox, a week of practices this week and next week, and some saved registers from the last four weeks.
  If the club is empty, make some with 1.4 and 1.7 first, then come back to 1.1 and 1.3.
- **Links to other pages.** Buttons such as **Plan boats for this session**, **Crew boats for this race**, **Open
  rower**, a rower's name in a list, **Water session**, **Land session** and the Notepad pencil open the Boats, Rowers,
  Workouts and Notepad pages. Each one is checked where it is used below: just confirm it opens the right page.
- Where this section says **laptop**, use a window at least 1,024 pixels wide. **Narrow** means a window dragged under
  1,024 pixels, or the iPad upright.

### 1.1 Needs you (the home)

1. Click **Needs you** in the side bar.
   - [ ] The title is **Needs you**. Under it, one line with today's date and `planning` the dates of next week
     (Monday to Sunday, or Sunday to Saturday if the club's week starts on Sunday).
   - [ ] Top right: **Share week** and **Add**.
   - [ ] Two totals across the top: **Answered next week** (for example `12 of 20`, small line **Tap to see who hasn’t**)
     and **Attendance · 4 wks** (a percentage, small line like `3 rowers under 70%`). If nobody has a next-week
     practice, the first shows a dash and **No practices next week**.
   - [ ] The side bar's **Needs you** has a number badge. It equals the count under **All** below.
2. Click the **Answered next week** total.
   - [ ] It turns picked (outlined) and the list shows only **Not answered** lines. Click it again: back to **All**.
3. Click the **Attendance · 4 wks** total.
   - [ ] Only **Coming less** lines show.
4. Under **Show** click each chip in turn: **All · N**, **Not answered · N**, **Coming less · N**.
   - [ ] The number on each chip is how many lines it shows. **Not improving** and **Empty seats** show only
     when there is something for them (sections 2.5 and 3.8 test them).
5. On the **Not answered** chip look at one line.
   - [ ] It has a round avatar with initials, the rower's name in bold, a coloured group tag (**Senior men**,
     **Novice women** and so on), and the reason: **Hasn’t said if they can come next week**.
   - [ ] It has a **Remind** button and a ✓ at the right.
6. Click the middle of that line (the name or the reason).
   - [ ] It opens a short list of facts: **Practices next week** (a number) and, if they have been to enough practices,
     **Attendance · 4 wks** with a percentage. Click again: it closes.
7. On a **Coming less** line:
   - [ ] The reason reads **Came to 50% of practices in the last 4 weeks** (the real percentage).
   - [ ] The fix button is **Open rower**. Click it: the rower's page opens (**Rowers** in the side bar, that rower picked).
   - [ ] Its facts show **Attendance · 4 wks** in amber and **Practices counted**.
   - [ ] A rower with fewer than 4 counted practices, or 70% or more, is not listed.
8. **Remind.** On the **Not answered** chip click **Remind** on one rower (Ben Carter, say).
   - [ ] A new tab opens at WhatsApp (web.whatsapp.com or the WhatsApp app asks which chat) with the message already
     written: `Hi Ben, can you say which practices you can make next week? rowingpals.com/go`. Nothing is sent until
     you choose a chat and press send. Close the tab without sending.
   - [ ] **Remind all** appears above the list only while **Not answered** is picked. Click it: WhatsApp opens with
     `Hi Ben, Tom and Sam, can you say …` (first names of every line shown, joined with commas and "and"). Close
     without sending.
   - [ ] **iPhone:** Remind does not make an app alert, only the WhatsApp message. The rower's phone shows nothing from
     this button. (The app's own alerts are checked in 1.4 and 1.10.)
9. **✓ Done today.** Click the ✓ at the right of one line.
   - [ ] The line goes. The counts on the chips, the side bar badge and the total's numbers drop by one.
   - [ ] Under the list: **Done today: 1** and **Undo**.
10. Clear a second line, then click **Undo**.
    - [ ] The second line (the one cleared last) comes back, **Done today: 1** remains. Click **Undo** again: the first
      comes back and **Done today** disappears.
11. Clear one line and reload the page.
    - [ ] It is still cleared (this browser remembers it for today).
    - [ ] It comes back **tomorrow** if it is still true. (To check without waiting: your computer's clock cannot be
      moved safely, so tick this one tomorrow morning and write the date you ticked it.)
    - [ ] A line that is cleared and then stops being true (the rower answers) is not counted.
12. When every line is cleared:
    - [ ] The card says **Nothing left here. Nice work.**
13. **Next week** column (on the right on a laptop, under the list when narrow).
    - [ ] The heading **Next week** with **can come, of N** (N is how many rowers are asked about any practice next
      week).
    - [ ] Seven days from the club's first day of the week, each with its practices: time, title, a bar and a number
      (how many can come). A day with nothing says **Rest day**. Cancelled practices are not shown.
    - [ ] A practice where **fewer than half** of the rowers it's for can come has an **amber** bar and number. Check
      one with exactly half (it is not amber) and one below half (amber). A screen reader reads the number as `3 of 8 can come, fewer than
      half`.
14. **Reload while the list is open, then change something elsewhere:** have the rower answer **Available** on the
    iPhone for next week's practice, then on the web click **Calendar** and back to **Needs you**.
    - [ ] The rower's **Not answered** line is gone. (The page asks for fresh answers when you come back to it if its
      last load is over 30 seconds old, so wait half a minute between going to **Calendar** and coming back.) **iPhone:** the rower's answer shows on the practice.

### 1.2 Calendar: the month with the week opened

1. Click **Calendar**.
   - [ ] The title is **Calendar**, with **Share week**, **Who’s available** and **Attendance** at the top right.
   - [ ] On a laptop: the month card on the left (month name and year, **Previous month** and **Next month** arrows,
     weekday letters, the weeks, and a key: **Session**, **Race**, **Available**) and today and tomorrow's sections on
     the right, headed `Today · Sun 13 Dec` and `Tomorrow · Mon 14 Dec`, each with **Add**.
   - [ ] The week that holds today is opened: each day in it shows chips (a time, an icon and a green tick with how many
     said **Available**) instead of dots. A day with nothing in an opened week says **Rest**.
   - [ ] Other weeks show a small dot per session (blue for a session, gold for a race).
   - [ ] Today's number is marked. Past days are quieter.
   - [ ] A line under the key says `Weeks start on Monday: change it in Club → Season. Tap a day to open its week.`
     (or Sunday).
2. **The week grid fits.** Make the browser window exactly **1,440 pixels** wide (or the nearest your screen allows;
   write the width down).
   - [ ] The month card and the day sections both show in full: **no sideways scroll bar** anywhere on the page, and no
     chip is cut off at the card's edge.
3. Click another day in a different week.
   - [ ] That week opens into chips and the previous one closes to dots. The right column now shows that day (headed
     with just its name and date, like `Fri 4 Dec`, not `Today ·`), and the address bar ends in `/calendar/2026-…` (the day).
   - [ ] Copy the address, open it in a new tab: you land on the same day.
4. Click **Next month**, then **Previous month**.
   - [ ] The month changes. Going to a month that holds today selects today. Going to any other month selects its
     first day.
   - [ ] **Today** appears next to the arrows whenever the chosen day is outside today's week. Click it: back to today.
5. Look at a day with a practice.
   - [ ] The card shows the start time over the end time, the title and place (`Water · UEA boathouse`), a line under
     it (the plan summary, who it's for, **every week** if it repeats), and three pills: **N available**, **N can’t**,
     **N no answer**. The numbers match who answered.
   - [ ] A practice with a plan (a weights or mixed session) has a small dumbbell in front of its title.
6. Look at a cancelled practice (cancel one in 1.4 first if there is none).
   - [ ] Its title is struck through and its pill is **Cancelled**, with no counts and no **Take register**.
7. A practice that has boats or a land session planned inside it:
   - [ ] They show as a row inside that practice's card (**Boats** with a line of how many boats, **Land session ·**
     the title with its time and zone), not as a second item on the day. Click **Boats** and **Land session**: the water session page and the land session's page open.
8. **Take register** (the row at the bottom of a practice's card).
   - [ ] It shows on practices today and earlier that aren't cancelled.
   - [ ] It does **not** show on a practice tomorrow or later.
9. On a day with a race or event:
   - [ ] A card with a flag (race) or calendar icon, the name, its days and place, and `N can race · N can’t · N no
     answer` (**can come** for an event). A race or event that does not ask has no counts.
10. A day with nothing:
    - [ ] It says **Nothing on. Use Add to set a practice, a land or water session, a race or an event.**
11. Under the month (laptop: under the month card; narrow: at the foot):
    - [ ] **Announcements** lists those on rowers’ Feeds and those that came off in the last two weeks (checked in 5.1), is left
      out when there are none, and says **Couldn’t load the announcements.** with **Try again** when they can't be read. **Challenges and erg events** lists those on now and coming up, and is left out when there are none
      (checked in 5.3 and 5.3b).
    - [ ] A card **Next week’s availability** with a summary, which opens Who's available.
    - [ ] **Races and events coming up** lists the next ones.
    - [ ] The last line: **Weekly practices fill in by themselves until their end date.**
12. **Narrow window:** drag the window under 1,024 pixels.
    - [ ] The month card sits above the day sections, and Announcements and the rest sit last. Nothing is cut off.

### 1.3 Add menu: ten kinds

1. Click **Add** on a day's section (on **Needs you** it's top right).
   - [ ] A menu **Add to Fri 4 Dec** (the day's name) opens with ten rows, each with an icon, a bold name, a line
     under it and a chevron, in this order: **Practice**, **Weights session**, **Mixed session**, **Announcement**, **Challenge**,
     **Erg event**, **Land session**, **Water session**, **Race or regatta**, **Other event**. (**Announcement**, **Challenge**
     and **Erg event** are new on the web: the iPhone has them in its "+" menu, not in the Calendar's Add.)
   - [ ] **Escape** or clicking outside closes it.
2. Click **Practice**.
   - [ ] The editor opens (1.4) for that day. For **Weights session** and **Mixed session** the editor starts as a
     weights or mixed session (1.5). **Race or regatta** and **Other event** open the race editor (1.9).
3. Click **Add** again, then **Announcement**.
   - [ ] A new announcement opens (5.1).
4. Click **Add**, then **Challenge**.
   - [ ] The **New challenge** editor opens (5.3). Go back without saving.
5. Click **Add**, then **Erg event**.
   - [ ] The **New erg event** editor opens (5.3b). Go back without saving.
6. Click **Add**, then **Land session**, then **Add**, **Water session**.
   - [ ] The land session editor (4.2) and the new water session (2.1) open.

### 1.4 Practice editor: a practice, new and edit

On a **laptop**:

1. Calendar → **Add** → **Practice**.
   - [ ] The editor opens in the **right column**, beside the month card (which stays). The title is **New practice**,
     with **‹ Calendar** at the left and **Save** at the right.
   - [ ] **What** is empty with the placeholder `Water, Erg, Circuits…`, and three quick picks below: **Water**,
     **Erg**, **Land training**. **Place** has the placeholder `UEA boathouse`.
   - [ ] **Date** is the day you chose, **Starts** is 06:30, **Ends** is 08:30. **Every week** is off.
   - [ ] **Squads** shows **Whole club** picked, then each squad as a chip.
   - [ ] **Remind rowers** is on, with `2 hours before. Rowers can turn this off in Settings.`
   - [ ] A line says how many rowers are notified: `N rowers are notified. Editing or cancelling this practice or
     its series notifies them again.`
   - [ ] **Save** is greyed out (nothing in **What** yet), and a red line says what is missing.
2. Click **Water**, type a place, set **Starts** 07:00 and look at **Ends**.
   - [ ] **Ends** moves to 09:00 (two hours after) while you haven't changed it yourself.
   - [ ] Set **Ends** earlier than **Starts**: a red line says **It has to end after it starts.** and **Save** greys out.
3. Pick **Novice women** (a squad) in **Squads**.
   - [ ] **Whole club** unpicks; the notified count changes. Click **Whole club**: the squads unpick.
4. Turn **Every week** on.
   - [ ] **Every week** shows the weekday name (`Fridays`) and **Until** appears, eight weeks on. Set **Until** before
     the first day: a red line **Repeat until a day on or after the first practice.**
5. Click **Save**.
   - [ ] You go back to the day. The practice is there, and each following week has one until **Until**.
   - [ ] The week the clocks change (25 Oct 2026 in London). First, so no real rower gets an alert: in the editor turn
     **Remind rowers** off, and under **Squads** pick a squad that holds only your test rower (no such squad yet? make
     one first in **Club** → **Squads**, section 5.2). Then make a weekly 06:30 practice starting Mon 19 Oct 2026 with
     **Until** 9 Nov 2026 (the editor lets you pick past days), then go to October and November on the Calendar. It
     starts at **06:30** on 19 Oct, 26 Oct and 2 Nov, and the week of 25 Oct shows seven separate days. Cancel the
     series afterwards (step 8): it is only for that one squad, so only your test rower gets **Practice cancelled**.
   - [ ] **iPhone (rower):** an alert **New practice** arrives, once, naming the coach and the practice (a series says
     it repeats every week). Tapping it opens the practice; **Available** and **Can’t** answer it. A rower outside the
     chosen squads gets no alert and no practice.
6. Click the practice, change **Place**, click **Save**.
   - [ ] Because it's in a series, a question **Save the change for** asks **This practice only** or **This and the
     rest of the series**, with **Cancel**. Choose **This practice only**: the other weeks keep their place.
   - [ ] Change the place again and choose **This and the rest of the series**: this and every later week change.
   - [ ] **Date** can't be changed on a series practice (greyed). **Every week** and **Until** are greyed too.
   - [ ] **iPhone (rower):** an alert **Practice changed** arrives for each save; the practice shows the new place.
7. Open a practice and click **Cancel this practice**.
   - [ ] A question **Cancel this practice?** says it comes off the calendar and everyone it's for is notified, with
     **Cancel practice** (red) and **Keep it**. **Keep it** closes the question and changes nothing.
   - [ ] **Cancel practice**: back on the Calendar the practice is struck through with **Cancelled**.
   - [ ] **iPhone (rower):** an alert **Practice cancelled**. The practice shows that the coach cancelled it.
8. Open another series practice and click **Cancel the whole series**.
   - [ ] **Cancel the whole series?** says this and every later one come off. **Cancel series**: this and every later
     practice are cancelled; earlier ones stay.
9. A practice that is not in a series shows only **Cancel this practice**. An already cancelled practice shows neither.
10. **Leaving with unsaved changes.** Open a practice, type something in **What**, then click **Boats** (or any other
    side bar item).
    - [ ] The browser asks **Leave without saving?**. **Cancel** keeps you here with your typing; **OK** leaves.
    - [ ] With changes made, press the browser's reload or close the tab: the browser's own leave warning appears.
      (On the iPad, closing the tab does the same.)
    - [ ] After **Save**, leaving asks nothing.
11. **A failed save.** Turn the Wi‑Fi off, click **Save**.
    - [ ] A red line under the buttons starts `Couldn’t save the practice.` and your typing is still there. Turn
      Wi‑Fi back on and click **Save** again: it saves once, not twice.

On a **narrow window** (under 1,024 pixels, or the iPad upright):

12. Calendar → **Add** → **Practice**.
    - [ ] The editor is a **page of its own** (the month is not beside it). **‹ Calendar** goes back to the day.
    - [ ] After **Save**, you are back on the Calendar at that day.

### 1.5 Weights and mixed sessions

1. **Add** → **Weights session**.
   - [ ] The title is **New weights session**. **What** starts as `Weights`. There is no **Water / Erg / Land
     training** row of picks.
   - [ ] A **Plan** card says **No exercises yet**, with **Add exercise**. **Save** is off and the red line says
     **Add at least one exercise.**
2. Click **Add exercise**.
   - [ ] **Add exercise** opens with **Cancel** and **Done**: **Name** (and quick picks), **Sets**, **Measured in**
     (**Reps** or **Seconds**), **Reps** (or **Seconds**), **Load** (**kg**, **% of max**, **Bodyweight**, **None**)
     and an optional **Note**.
   - [ ] **Done** stays off until the name is filled. Use `Back squat`, 4 sets, 6 reps, **kg**, **Weight** 80, Done.
   - [ ] The exercise shows in the Plan with a detail line like `4 × 6 · 80 kg`. Add a second one.
   - [ ] **Move up** / **Move down** (↑ and ↓) reorder the rows (the top one's **↑** is greyed, the last one's **↓**
     too). You can also drag a row by holding it.
   - [ ] Click an exercise: **Edit exercise** opens with **Remove exercise** in red at the bottom; it takes the item
     out.
   - [ ] A weight that isn't a number or is outside 0.5 to 500 kg, or a **% of max** outside 1 to 150, shows a red
     line and keeps **Done** off.
3. **Add** → **Mixed session**.
   - [ ] The title is **New mixed session**, **What** starts as `Circuits`.
   - [ ] The Plan card has **Add exercise** and **Add erg piece**. The red line says **Add at least one exercise or
     erg piece.**
   - [ ] **Add erg piece**: **Measured by** **Time** or **Distance**, the **Time** (typed as digits, the colon goes in
     as you type) or **Distance** in metres, **Rate · optional**, **Note · optional**. **Remove erg piece** appears
     when editing.
   - [ ] A **Rounds** row with **Fewer rounds** (−) and **More rounds** (+), between 1 and 20, with the line `The whole
     plan, start to finish, this many times.`
4. Save the weights session, then the mixed session.
   - [ ] On the Calendar each has a dumbbell in front of its title, and the line under it summarises the plan.
   - [ ] **iPhone (rower):** the practice shows the plan: exercises with sets, reps and load, and for the mixed one
     the erg pieces and the number of rounds, in order.
5. Open the saved weights session, change an exercise, **Save**.
   - [ ] Weights and mixed sessions in a series ask **This practice only** or **This and the rest of the series**.
   - [ ] If the practice saves but its plan doesn't (rare: Wi‑Fi off at the wrong moment) a red message says **The
     practice is saved but its plan isn't. Try again.** with **Retry**. Retry saves only the plan.

### 1.6 Who's available

1. Calendar → **Who’s available**.
   - [ ] The title is **Who’s available**, with **Share week** and **Calendar** at the top right. **This week** and
     **Next week** are two chips, with **Next week** picked.
   - [ ] A line under them: `Mon 14 Dec – Sun 20 Dec · 12 of 20 rowers have answered · All squads`.
2. For each of the four groups (**Senior men**, **Senior women**, **Novice men**, **Novice women**; a rower without
   one is in **Not set**):
   - [ ] A card with the group's name and `N rowers`, a column per practice of the week (`Mon` over `AM` or `PM`),
     a row of marks per rower (name as `Tom A.`), and at the foot **Can come** with a number per practice.
   - [ ] Marks: **✓** green is available, **✗** is can't, **–** is no answer, and a **blank cell** is a rower the
     practice is **not for** (outside its squads).
   - [ ] **The "no answer" dash is readable in light mode.** Switch your computer to light appearance (or the
     browser's Settings → Appearance → Light) and look at the **–** marks: each dash is clearly visible against its
     card, not a faint line you have to hunt for. Then dark mode: also visible. If it is hard to see in either,
     write which and send a screenshot.
   - [ ] **The week grid fits.** At 1,440 pixels wide, with a full week of practices (seven or more columns), no card
     has a sideways scroll bar; every column shares the width.
3. Click a group's name.
   - [ ] The rows close (only the header, the columns and **Can come** stay). Click again: they open.
4. Click a practice's column heading (`Mon` over `AM`) in any card.
   - [ ] That column is tinted in every group, and **At a glance** below picks the same practice.
5. **At a glance:**
   - [ ] One row per practice: `Mon 06:30` and its title, a bar (green for available, grey for can't) and
     `7 ✓ · 2 ✗`. Click a row: it becomes the picked practice.
6. **The picked practice** (to the right on a laptop, below At a glance when narrow):
   - [ ] A heading like `Mon 14 Dec · 06:30 water`, the place under it, then **Available** with a number.
   - [ ] **Only rowers who said Available** are listed, grouped (**Senior men**, …) with `N of M` on each group header.
     Rowers who said can't, or haven't answered, aren't listed.
   - [ ] A cox has a **COX** pill. A rower with a side shows it in grey (**Stroke side**, **Bow side** or their usual).
   - [ ] **Nobody yet.** shows when nobody has said Available.
   - [ ] Click a group header: that group's list closes.
   - [ ] **Plan boats for this session** opens the water session for that practice (crewing is in section 2), and the note about only available rowers being offered.
7. **This week** / **Next week**: click **This week**.
   - [ ] The cards change to this week's practices and answers. The one you had picked clears.
8. **Races** lists races (and events that ask) in that week with `N can race · N can’t · N no answer`; each opens
   its page (1.10).
9. A week with no practice says **No practices this week yet. Add them from the Calendar.**
10. **iPhone (rower):** answer **Can’t** to a practice, then on the web click **This week** / **Next week** to
    reload it: the rower's mark becomes **✗**.

### 1.7 Take the register (iPad held sideways)

Since 2026-12-15 the register, a session's boats and an erg session's results are tabs on the session's own page, and saving the register stays
there (`web-review-phase-2.md`, section 5). Use those steps where they differ.

Do this on an **iPad held sideways** (1,180 × 820), or, without one, a laptop browser window dragged to **1,180 by 820**
pixels. On a narrow window it is one column; check that too.

1. Calendar → today's (or an earlier) practice → **Take register**.
   - [ ] The title is **Register**, with **Calendar** at the left. There is no **Save** at the top.
   - [ ] A card with the practice's title, who it's for (**Whole club** or the squads) as a small tag, a line `Mon 14
     Dec · 06:30–08:30 · UEA boathouse`, and four counts: **present**, **late**, **absent**, **excused**.
   - [ ] A note: **“Suggested” ticks come from sessions posted today: check them before saving. Your mark always counts
     over the rower’s own answer.**
   - [ ] A heading `Whole club · 20` and the rowers below in **two columns** (sideways), one on a narrow window.
2. Look at one rower.
   - [ ] Their initial, their name, a line of what they said and did (`Said available · checked in 06:28`, `Can’t make
     it · “Exam tomorrow”`, `No reply · posted a session today`, `No reply`), and four buttons: **Present**,
     **Late**, **Absent**, **Excused** (one picked).
   - [ ] Starting marks: checked in → **Present**. Posted a session today (not checked in) → **Present** with a
     **Suggested** tag. Said Can't → **Excused**. Said Available but didn't check in → **Absent**. No reply and no
     session → nothing picked.
   - [ ] Every button is at least a finger wide (easy to hit on the iPad).
3. Tap **Late** on one rower, **Absent** on another.
   - [ ] The four counts at the top change straight away.
   - [ ] A **Suggested** tag shows only while that rower's mark is **Present**: tap another mark and it hides; tap
     **Present** again and it comes back. It goes for good once you save.
4. Scroll the list.
   - [ ] **Save register** stays at the **bottom** of the window as you scroll, not at the end of the list.
5. Tap **Save register**.
   - [ ] It says **Saving…** and you go back to the Calendar at that practice's day.
6. Reopen the register.
   - [ ] Your marks are kept, with **Suggested** gone. Change one rower from **Present** to **Late**, save and reopen:
     their row says `You changed Present → Late at 17:45` (the time you made the change; your name instead of
     **You** if another coach does it).
7. Change a mark and, without saving, click **Boats** in the side bar.
   - [ ] **Leave without saving?** appears. After saving, it doesn't.
8. A practice with nobody in it says **Nobody is in the squads this practice is for.** and **Save register** is off.
9. A failed save: Wi‑Fi off, **Save register**:
   - [ ] A red line **Couldn’t save the register.** and your marks are still there.
10. **iPhone (coach):** the same practice's register shows the same marks.
11. Rotate the iPad upright:
    - [ ] One column; the page stays on the same register; **Save register** is still at the foot.

### 1.8 Attendance

1. Calendar → **Attendance**.
   - [ ] The title is **Attendance** with **‹ Calendar**. A card: **Current term** with its name and dates, and
     **Edit dates** (which opens **Club**, 1.9). With no term holding today it says **No term set for today**.
   - [ ] Three choices: **This term**, **4 weeks**, **Custom**. **This term** is picked.
2. Look at the lists (side by side on a laptop, stacked when narrow):
   - [ ] **By squad**: each squad with `N of M practices` and a percentage, highest first. **No squads yet.** if none.
   - [ ] **By rower**, with **Lowest first**: each rower who has something counted, with their squad and `N of M`,
     lowest percentage first. Rowers with nothing counted aren't listed. **No registers taken in these dates yet.** if
     none.
   - [ ] Under them: **Present and Late count as attended. Excused practices are left out of the total.**
   - [ ] Cancelled practices and practices that haven't started aren't counted.
3. Pick **4 weeks**.
   - [ ] The lists reload for the last 28 days to today.
4. Pick **Custom**.
   - [ ] **From** and **To** date boxes appear (28 days ago, and today). Change them: the lists reload. Put **From**
     after **To**: it still works (the two swap).
5. With no term set, **This term** says **Set this term’s dates with Edit dates, or choose 4 weeks or Custom.**
6. Add up one rower by hand from the registers (for example 3 present, 1 late, 1 absent, 1 excused):
   - [ ] They show `4 of 5` (80%).
7. **iPhone (coach):** Calendar → Attendance for the same dates shows the same percentages.
8. Click a rower's name in **By rower**: it opens that rower's page (the Rowers page, as in 3.4).

### 1.9 Club → Season: terms and Week starts on

1. Click **Club** in the side bar.
   - [ ] The title is **Club**. A section **Season** has **Term dates** with **Save** (greyed), the note **Attendance’s
     This term counts from the first day of the term holding today.**, one card per term and **Add a term**. Below,
     **Week starts on** with **Monday** and **Sunday**.
2. Click **Add a term**.
   - [ ] A new card: **Term** (placeholder `Autumn`), **First day** (the day after the last term, or today), **Last
     day** (ten weeks on), **Delete term** in red. **Save** stays off until **Term** has a name.
   - [ ] Give it no name: red **Give every term a name.** Set **Last day** before **First day**: red **A term has to
     end on or after its first day.**
3. Name it `Spring`, click **Save**.
   - [ ] **Saved.** appears under the cards. Reload: the term is still there.
4. Change a term's **Last day** and save; delete one with **Delete term** then **Save**.
   - [ ] Only what changed is sent. The deleted term is gone after reload.
   - [ ] Edit something without saving, then click **Calendar**: **Leave without saving?** appears.
5. Go to **Attendance**.
   - [ ] **Current term** shows the term holding today with its dates.
6. **Week starts on:** click **Sunday**.
   - [ ] The choice changes at once, with no Save button. Go to the Calendar: the weekday letters start with **S**,
     the opened week runs Sunday to Saturday, and the note under the month says **Weeks start on Sunday**.
   - [ ] Who's available's weeks and **Next week** on **Needs you** also run Sunday to Saturday.
   - [ ] **iPhone (coach and rower):** their Calendar's weeks start on Sunday too (a reload or reopening the app may
     be needed).
   - [ ] Click **Monday** to put it back.
7. If the change can't be made (Wi‑Fi off), the choice jumps back and a red line says `Couldn’t change the week
   start.`

### 1.10 Races and events

1. Calendar → **Add** → **Race or regatta**.
   - [ ] The title is **New race or event**, with **Race or regatta** and **Other event** (the first picked), **Name**
     (placeholder `Norwich Autumn Head`), **Place**, **First day**, **More than one day** (off), **Squads**, **Ask who
     can race**, **Note** and a line saying how many rowers are told. The button is **Add** (greyed until it has a name).
2. Fill it in, turn **More than one day** on (**Last day** appears, not before **First day**), click **Add**.
   - [ ] You are back on the Calendar at its first day; the race is on its days with a flag and `0 can race · 0 can’t ·
     N no answer`. **Races and events coming up** lists it.
   - [ ] **iPhone (rower):** an alert for the new race or event arrives, naming the coach, the race and its days,
     and the rower can answer **Available** / **Can’t** under it in the Calendar.
3. Click the race.
   - [ ] **Race** page: a card with **Race**, the name, the days, place and squads, the note and three counts (**can
     race**, **can’t**, **no answer**). Lists **Can race**, **Can’t race**, **No answer yet** (each with a number;
     **Nobody.** when empty). Rowers show their side or, for can't, their reason in quotes.
   - [ ] A list over eight shows **and N more**; click it for the rest.
   - [ ] Buttons **Crew boats for this race** (opens the water session for that race, section 2) and **Edit race**.
4. **iPhone (rower):** answer **Can’t** with a reason "Exam", then reload the web race page.
   - [ ] The rower moves to **Can’t race** with `“Exam”`.
5. **Edit race**: change the **Name**, click **Save**.
   - [ ] The name changes everywhere. Choose **Other event** and save: it becomes an event (**Ask who can come**,
     **can come**, **Can come** lists).
   - [ ] **iPhone (rower):** the event shows the new name. **No new alert arrives for an edit or a delete: only a new
     race or event sends one.** (That is how the app works on the iPhone too.)
6. Turn **Ask who can race** off and save.
   - [ ] The race page says **Rowers aren’t asked who can come to this one.** and a hint to turn it on in Edit.
7. **Delete race** (or **Delete event**): click it.
   - [ ] **Delete Norwich Autumn Head?** says it comes off everyone's calendar with every answer, with **Delete** (red)
     and **Cancel**. **Delete** takes it off; **iPhone:** gone from the rower's Calendar.
8. Leaving the editor with a changed **Name** asks **Leave without saving?** (as 1.4, step 10).
9. **Try again.** Turn Wi-Fi off, then open an existing race from the Calendar and click **Edit race** (or open the editor by
   going Back and forward in the browser's history, without reloading the tab).
   - [ ] A red message starts **Couldn’t load this.** with the reason, and a **Try again** button. Turn Wi-Fi on and click
     **Try again**: the form fills in with the race.
   - [ ] On a **new** race with Wi-Fi off the squads can't load: the same message and **Try again** show above the form. Type a
     **Name**, turn Wi-Fi on and click **Try again**: the message goes and the **Name** is still there.

### 1.11 Share week: laptop, iPad and the iPhone's picture

1. On the **laptop**: Calendar → **Share week** (or **Needs you** → **Share week**).
   - [ ] A box **Share week** opens over the Calendar, with **Close**, **Which week** (**This week**, **Next week**),
     **Who for** (**Whole club** and each squad), a preview picture and the buttons.
   - [ ] On a laptop the buttons are **Copy picture** (Chrome, Edge, Safari) and **Download picture**; there is no
     **Share** button (the browser can't share a file there).
2. Switch **Next week**.
   - [ ] The preview heading says **Next week** and the dates move on by seven days. They start on the club's chosen
     first day of the week.
3. Pick a squad in **Who for**.
   - [ ] The squad name appears under the heading with the dates. Only that squad's items and the whole-club items show.
4. A week with nothing: **Nothing planned yet** shows and can still be shared.
5. Click **Download picture**.
   - [ ] A file `rowing-pals-week-2026-12-14.png` (the week's first day) is saved to Downloads. Open it: the picture
     is a dark card with the title, a card per session (day and time in blue), the footer **Attendance can be done at
     rowingpals.com/go** and the **ROWING PALS** name.
6. Click **Copy picture**, then paste into a chat or a document (⌘V).
   - [ ] **Picture copied.** appears and the paste shows the same picture.
7. **Compare with the iPhone.** Make the same picture on the iPhone: Calendar → the share icon → same **Which week**
   and **Who for** → **Save Image** (or send it to yourself). Put the iPhone's picture and the downloaded one side by
   side on the laptop.
   - **What counts as a pass:** the same title, dates, who-it's-for line, the same rows in the same order with the
     same days and times, no rower names, no cancelled practices, the same footer and name; the same colours (dark
     ground, blue times) and the same proportions. **Line breaks inside a long title may differ**, because the web
     picture is drawn with the browser's fonts and the iPhone's with Apple's; a title that wraps onto two lines on
     one and not the other, or slightly different letter shapes, is fine. A missing row, wrong time, a light ground or
     text cut off at the edge is a fail: send both pictures.
8. On the **iPad**: Calendar → **Share week** (tap, not hover).
   - [ ] The buttons include **Share** (and **Download picture**; **Copy picture** if Safari offers it).
   - [ ] Tap **Share**: the iPad's share sheet opens with the picture and the text **https://rowingpals.com/go**. Choose
     **WhatsApp** (or **Notes**): the picture goes with the link. Closing the sheet without sharing shows no red error.
9. Press **Escape** or **Close**: the box closes and you are on the Calendar.
10. Wi‑Fi off before opening: the box says `Couldn’t load it.` with **Try again**.

### 1.12 What to send back

If anything above didn't match, send a screenshot with the step number. Say which **iPhone** lines you skipped, and the
window width you used for the 1,440-pixel checks.

## 2. Phase 2: boats (Boats tab, water sessions, crewing, Needs you boat lines)

No migration and no SQL in this phase. You need a coach account, **at least six rowers** in the club (two of them with
erg posts so they have a **2k pred.**, one a cox if you can), and a **rower** account on the iPhone that is one of the
six. The **iPhone coach app** on the same account is used for the "same as the phone" checks (marked **iPhone**; skip
them if you have no iPhone and say so). Do 2.1 to 2.5 on the **laptop** at about 1,440 px wide, 2.6 on the **iPad**.

### 2.1 Make a water session from a practice and from a race

1. Calendar → open a **practice** that is for the whole club (or make one: Add → Practice, **Save**). Scroll to the
   availability list and click **Plan boats for this session**.
   - [ ] The Boats tab opens on a **water session** form (the practice's title and time filled in) and the page says it
     is new.
2. Press the browser's **Back**, then click **Plan boats for this session** again.
   - [ ] It opens the **same** session, not a second one. Boats tab → **Upcoming** lists that session once.
3. Calendar → open a **race** (Add → Race if you have none) → click **Crew boats for this race**.
   - [ ] A water session opens for the race; click **Crew boats for this race** again from the race: the same session
     again, still one in the list.
4. Boats tab → **New water session** (top right). Fill **Title**, **Date**, **Starts**, **Ends**. **Save**.
   - [ ] The session opens and saves. Press **New water session** again straight away.
   - [ ] The form is **empty** (no title or times left over from the one you just made).
5. **Try again.** Turn Wi-Fi off and click **Boats** in the side bar (or go to another page and back).
   - [ ] A red message starts **Couldn’t load boats.** with the reason, and a **Try again** button. Turn Wi-Fi on and click
     **Try again**: the sessions list appears and the message goes.
6. **Leaving a water session asks if it couldn't save.** Open a water session, change its **Title**, then turn Wi-Fi
   **off** and click another side-bar page (for example **Calendar**).
   - [ ] The page waits a moment, then the browser asks **Couldn’t save: …. Leave anyway?** with the reason. Click **Cancel**:
     you stay on the water session, and a red line says **Couldn’t save the session.**
   - [ ] Click another page again and this time **OK**: you leave, and the change isn't kept.
   - [ ] Change the **Title** again with Wi-Fi **on** and click another page: you leave straight away with no question, and
     coming back to the session shows the new **Title** (it saved first).
   - [ ] With the **Title** changed and not yet saved, close the browser tab: the browser's own "leave site?" warning shows.
     After **Save changes** (button reads **Saved ✓**), closing the tab shows no warning.

### 2.2 Crew a boat on the laptop

1. Open a water session → **Add a boat** → pick **Boat type** **4-** and **Rigging** → **Add**. (Or **Saved boats** if
   you have one.)
   - [ ] The boat page opens with the boat **drawn top down on open water**, seats numbered from bow, a seat button
     under each seat, and the **Crew** picker of rowers on the side.
2. Click the **Save boat** button while the **Boat name** is empty.
   - [ ] Save boat is **greyed** and the line **Give the boat a name.** shows under it.
3. Type a **Boat name** ("Four A"). Click seat **1**, then click a rower in the picker. Keep going until all four seats
   are filled; the picker moves on to the next empty seat each time.
   - [ ] Each rower appears under their seat as a tag; the rower disappears from the picker's **Not in a boat yet** list
     (or shows where they already are).
   - [ ] Each rower in the picker shows **Stroke side · 2k pred. m:ss.s** (or **Predicted times aren't available.**, or
     **Cox** for a cox), and a seat they don't suit shows a short note instead of failing silently.
4. Click a seat that holds a rower, then **Empty this seat**.
   - [ ] The seat empties and the rower is back in the picker.
5. Click **Save boat**.
   - [ ] You return to the session; the boat is listed with its crew; there is **no** red error.
6. Two coaches saving at once: open the **same boat** in a second browser window, put the same rower in a boat in both,
   save one, then the other.
   - [ ] The second shows the database's **"X is already in Y."** under **Save boat** and **keeps what you typed**.
7. Change the **Colour** (leave one boat **Any colour**).
   - [ ] The boat's shell takes the colour on the page and in the session list. **Any colour** gives the default shell.
8. Make a second session and click **Delete boat** on one of its boats.
   - [ ] It **asks first** (Cancel keeps the boat; confirming removes it).

### 2.3 Swap by dragging (laptop mouse first, then iPad in 2.6)

1. In a crewed boat, press and drag a rower's tag from one seat onto another seat that holds someone else.
   - [ ] The two **swap**; dropping on an empty seat **moves** the rower there. Dropping outside any seat puts the
     rower back where they were.
2. **Tap-then-tap** does the same without dragging: click a seat that has a rower, then click another seat.
   - [ ] Same swap. Nothing needs hover.
3. Press **Tab** to a seat button.
   - [ ] A visible **focus ring** shows on it; **Enter** picks it up like a click.
4. Seat notes: a rower on the wrong side for a seat shows a small pill (**Usually…** or **Cox**).
   - [ ] The pills read clearly, are not cut off and do not cover the rower's name. **iPhone:** the iPhone shows only
     the **Usually…** and **Cox** notes; the web may show more, tell me if so.

### 2.4 Send, and the rower's phone

1. On the session page, with at least one crewed boat that is not sent, click **Send to N rowers**.
   - [ ] The button shows the real number of rowers, then reads **All boats sent** and cannot be pressed again. The
     boat shows as sent.
2. On the **rower's iPhone** (the rower you put in the boat):
   - [ ] A notification **Your boat** arrives (or it shows in the app's alerts); tapping it opens the session with
     **Your boat**: the shell with their seat.
   - [ ] The boat shows on the **Feed** (a boat card with the crew), drawn like the web page's boat.
3. Change one seat after sending and press **Send** again.
   - [ ] It offers to send to the changed rowers only, not everyone.
4. **iPhone:** open the same boat in the coach's iPhone app.
   - [ ] The **2k** under each seat name is the **same time** as on the web page for every rower.

### 2.5 Needs you: the boat lines

1. Make a session for tomorrow with **no boats**, and another for tomorrow with a four that has **one empty seat**,
   and a third with a **full four that is not sent**. Make a fourth **eight days from today** with no boats.
2. Open **Needs you**.
   - [ ] The third total is **Boats to finish**, the number of those sessions: **3** (the eighth day's is not counted).
   - [ ] A chip **Empty seats · 3** shows. **All** includes the three lines.
   - [ ] The no-boats session reads **Not crewed yet**; the four reads **<title>: 1 empty seat, not sent to the crew yet**
     (or the matching words); the full one reads **Not sent to the crew yet**.
3. Click each line's name.
   - [ ] **When**, **Seats filled** (amber when not full) and **Sent** show.
4. Click **Crew boat** on the empty-seat line, then the not-crewed line, then the not-sent line.
   - [ ] The first opens that **boat's crewing page**; the other two open the **water session** (where **Send** and **Add
     a boat** are).
5. Click the total **Boats to finish**.
   - [ ] The filter changes to **Empty seats**.
6. Crew and send everything.
   - [ ] On return to Needs you the three lines are gone and **Boats to finish** says **0**.
7. Click the ✓ on a boat line.
   - [ ] It moves to **Done today: N**; **Undo** brings it back.
8. Calendar → the practice you planned boats for.
   - [ ] Its card has a **Boats** row reading, for example, **2 boats crewed · 9 rowers · sent** (**1 of 2 sent**, **not
     sent**, or **No boats yet** as the state is). **iPhone:** the same words on the coach's Calendar.

### 2.6 iPad (held sideways, then upright)

1. Boats tab → open a session → open a boat.
   - [ ] The boat is drawn and the seat buttons are at least as big as a finger (44 px); the picker fits beside or
     under it.
2. Touch-and-hold a rower's tag for about half a second, then drag it onto another seat.
   - [ ] The tag lifts and follows your finger; letting go swaps or moves it. **A plain swipe or scroll does not pick
     the tag up.**
3. Do 2.3 step 2 (tap, then tap) with your finger.
   - [ ] Same result with no dragging.
4. Add an **8+**. Drag a rower while the eight is wider than the screen.
   - [ ] The eight scrolls sideways. **Dragging over the edge does not scroll it by itself** (a known limit): scroll
     first, then drag. Tell me if that is a problem.
5. Try the leave warning: change a seat and close the tab or press the browser's back.
   - [ ] The browser's own **leave warning** appears. Leaving without changes shows none.

### 2.7 Look: all eight boats, dark and light

Do this in dark, then switch the device to light and do it again.

1. Make one boat of each type: **1x, 2x, 2-, 4-, 4+, 4x, 4x+, 8+**, each with a full crew, in one session. Open the
   session list and then each boat's crewing page.
   - [ ] On both pages every boat is drawn **top down on water**, to **one scale** (an eight is longer than a single),
     crew balanced, with the seat tags under it, and the coxed boats show a cox.
   - [ ] The **water panel's corners** are rounded and the water fills the panel to its edges (no square patch or gap).
   - [ ] Colours, shell shape, oars and names are legible in dark and in light.
2. **iPhone:** open the same session on the coach's iPhone, **Boats**, and the same boats on the **Feed** as the rower.
   - [ ] Each boat type looks the same on the web as on the phone (same shape, side of the oars, seat order, tags).
3. At **1,440 px** wide, open the **8+**'s crewing page, then repeat on the iPad width.
   - [ ] The eight fits (or scrolls sideways in its own strip) with no seat cut off and no overlap of tags or buttons.
4. Open the **Boats** tab with no session picked, on a wide window.
   - [ ] The detail beside the list shows **today's first boat** if there is one (the default boat); with none, a
     neutral empty state, not an error.
5. Saved boats: **Boats** tab → **Saved boats** → **New saved boat**. Save, then open it, change and **Save boat**.
   - [ ] The list updates at once; **Delete boat** asks first.

### Added beyond the iPhone: keep or drop?

Tell me for each whether to keep it or drop it:

- A **New water session** button in the Boats tab's header (the iPhone starts one from the Calendar).
- **Delete boat** and the session's boat delete **ask first** (on the iPhone they delete on swipe).
- **Give the boat a name.** under the disabled **Save boat**.
- The label **Any colour** in the colour picker.

Compare opening the crewing page with rowers at the top of the picker (`?with=`) is checked in 3.6.

## 3. Phase 3: rowers, Compare, test scores

This phase needs **one migration** on staging (3.0), then the checks. 

### 3.0 Run the migration on staging

This adds who typed a rower's score, and the function the web page calls when a coach adds a test score. It changes no
existing data. It is safe to run twice.

1. Open the Supabase dashboard in your browser and click the **staging** project (the one the phone and
   rowingpals.com use, not production).
2. In the left column click **SQL Editor**, then click **New query** (top left).
3. Open the file `docs/migrations/2026-12-14-coach-entered-bests.sql` in your editor, select **all** of it
   (Cmd+A), copy it (Cmd+C), click in the empty query box in Supabase and paste (Cmd+V). Check the first line begins
   `-- Coaches can enter a rower's test score`.
4. Click **Run** (bottom right of the query box, or Cmd+Return).
   - [ ] The result panel says **Success. No rows returned**.
5. Click **Run** a second time.
   - [ ] It says **Success. No rows returned** again (running it twice does no harm).

**Check it afterwards, no ids needed.** Paste this in a new query and Run. It only reads.

```sql
select
  (select count(*) from information_schema.columns
    where table_name = 'declared_bests' and column_name = 'entered_by') as entered_by_column,
  (select count(*) from pg_proc
    where proname in ('coach_set_declared_best', 'coach_delete_declared_best')) as functions,
  (select count(*) from pg_trigger
    where tgname in ('declared_bests_guard_entered_by', 'declared_bests_stash_entered_by')) as triggers;
```

- [ ] It shows `entered_by_column` **1**, `functions` **2** and `triggers` **2**.

**Checking a saved score later.** When you have added a score on the web page, tell me and send a screenshot of
Supabase → **Table Editor** → `profiles` showing the rower's row and the coach's row (the `id` column), so I can fill in
the ids. The query will look like this, ids left for me:

```sql
select id, user_id, distance_m, time_ms, set_on, entered_by
from declared_bests
where user_id = '<ROWER_ID>' and entered_by = '<COACH_ID>';
```

It should show one row with the distance, time and day you typed and `entered_by` the coach's id.

**What to know before testing a score**

- The coach's score **replaces the rower's own best for that test** (a 2k score replaces their 2k; a 30 minute score
  replaces their 30 minute best and never a distance best such as 7,500 m). Other bests are untouched. A time that is not
  one of the standard tests only replaces a best with the same distance and the same time.
- To appear on a test leaderboard the rower needs a **gender** set on their profile (and the score must be one of the
  standard tests).
- The leaderboard date comes from when the best was **first saved**, not the day you typed as the rowing date. That is
  how entered bests already work; the typed day is what the Pace Engine uses.
- The rower's own app keeps the "entered by coach" mark while they leave that best unchanged; changing it in Your bests
  makes it theirs.

### 3.4 Rowers and a rower's page

No migration. Use a club with at least four rowers in two squads, one rower with no session for over 10 days, one who is
behind this week's target, and one with a 2k test. Compare each line with the **Rowers** tab on the coach's iPhone.

1. Click **Rowers** in the side bar (a window at least 1,024 pixels wide).
   - [ ] The title is **Rowers**. Under it a button reads **All squads · Behind target**.
   - [ ] Three tiles: **behind target**, **flagged** and (once any set workout or practice register exists)
     **attendance**, with the same numbers as the iPhone's.
   - [ ] **This week · N rowers**, then one card per rower: initials, name, their squads (or their level), attendance
     top right (for example **80% attendance**), **22.0 / 70 km this week** and **3 sessions**, a thin bar (red while
     behind), **2k PB 7:05.2** and **Predicted 7:01 ±4s** (a dash when there is none), and red flag chips such as
     **No session in 17 days**.
   - [ ] Under the cards: **Predictions and flags come from the Pace Engine.**
   - [ ] The page to the right shows the first rower's page, and that card has a blue edge.
2. Click the **All squads · Behind target** button.
   - [ ] A **Show** panel opens with **Reset** and **Done**, a **Squad** card (**All squads** and each squad with how many
     rowers) and a **Sort by** card with seven orders: **Behind target, On target, Best to worst, Worst to best,
     Attendance, Not logged, Name**, each with a line under it, and a tick on the one chosen.
   - [ ] Pick **Name** and one squad: nothing changes in the list until you click **Done**. After **Done** the button
     reads **<squad> · Name**, the list is that squad A to Z, and **This week · N rowers** counts only them.
   - [ ] Open it again, click **Reset** then **Done**: back to **All squads · Behind target**.
3. Click a rower's card.
   - [ ] The address becomes `/coach/rowers/<id>`, the card gets the blue edge and the page beside it changes.
   - [ ] If you pick a squad that does not hold that rower, the page beside shows the first rower in the list.
4. On the rower's page, check each section in this order (it is the iPhone's order):
   - [ ] Round avatar, name, squads, then chips: **Age 22** and **74.0 kg** only when the club's database gave them (a
     junior's weight is never shown: no chip at all), **Private account** for a private rower, and a **Compare this
     rower** button.
   - [ ] A card for each flag (red for **No recent session** and **Elevated recent effort**, grey for **Likely
     mis-tagged sessions**) with its longer line.
   - [ ] The week card: km **of 70 km** (red while behind), sessions, predicted time with **pred. ±4s**, and the bar.
   - [ ] **Weekly volume · 8 weeks**: eight bars, this week's in blue and earlier weeks faint, the first week's date under
     the left and **This week** under the right.
   - [ ] **Zone mix · last 4 weeks**: one bar split in shades of blue, then each zone and its percentage.
   - [ ] **Effort trend**: **Average effort per session** and this week's figure (**No ratings this week** when none),
     then the chart: 0 to 10 up the side, dashed grid, a line with a dot for each rated week, a dashed **4-week avg**
     line. The latest rated week is picked. Click another dot, or click the chart, to read that week in the panel under
     it. Press Tab to reach the dots and Enter to pick one.
   - [ ] **Tests**: the latest result at each test with the day, watts and **W/kg** (for example
     `14 Sep · 291 W · 3.94 W/kg`), a **PB** tag on a best, and the time (or distance for a timed test) on the right.
   - [ ] **Attendance · this term** with **3 of 4**, one square per register mark (P, L, A, E), only when marks exist. With
     no term holding today it says **Attendance · last 8 weeks**.
   - [ ] **Posts**: up to 30 photo squares. Private posts of that rower are not there. A post with no photo is an empty
     square.
5. Click **Compare this rower**.
   - [ ] The address becomes `/coach/compare?with=<id>`. Compare opens with that rower ticked (3.6).
6. Make the window narrower than 1,024 pixels.
   - [ ] The list fills the window. Clicking a card shows that rower's page with **Back** above it; **Back** returns to
     the list. On a window about 750 pixels wide the page's sections sit in two columns.
7. Type `/coach/rowers/nobody` in the address bar (a made-up id).
   - [ ] **That rower isn’t in your club.** shows in red.
8. Turn the network off in the browser's developer tools and reload the Rowers page.
   - [ ] A red message starts **Couldn’t load your rowers.** with **Try again**. Turn the network back on and click it:
     the list appears.
9. **Compare with the iPhone** (skip without one): the same rower on the iPhone's Rowers tab has the same km, sessions, PB,
   predicted time and flags; on their page the same volume bars, zone percentages, effort figures and tests.
10. **Dark and light:** switch the computer between dark and light mode. Text, red flags, the bars and the chart stay
    readable in both.

11. **A test opens its PB history.** On a rower's page click the **2k** line under **Tests** (a rower with at least two 2k
    results, ideally one set more than 3 months ago).
    - [ ] The address becomes `/coach/rowers/<id>/pb/2k` and the page beside the list (on a narrow window the whole page,
      with **Back**) shows **PB history · 2K** and the rower's name under it. **Back to rower** returns to the rower.
    - [ ] A card **Current personal best** with the time in purple, its day (for example **14 Sep 2026**) and on the right
      **0:24.8 faster** (a timed test says **500m further**). With only one result there is no such tag.
    - [ ] **3 months · 6 months · All time**, with **All time** chosen. Choose **3 months**: only the personal bests in
      those months stay; with none it says **No personal bests in this period.** and the current best card stays.
    - [ ] **PB progression** with **Lower is faster** (a timed test: **Higher is further**) and **Time · min:sec** under
      it. A line with a dot for every personal best, five dashed grid lines with times at the side, the first and last
      month under the ends (for example **Jan 26**), the chosen dot purple with a dashed line through it.
    - [ ] Under the chart: the chosen result's day, **Latest personal best** (or **Personal best**) and its time. Click
      another dot, or the chart, move the slider, or click **Previous** / **Next** (or a row below): all of them move the
      same choice. Press Tab to reach the dots and Enter to pick one.
    - [ ] **Personal best history**: newest first, each row a day, **Current PB** (blue) on the latest and **Personal
      best** on the others, and the time on the right.
    - [ ] A test with no results says **No 2k results yet.** Switch the network off and reload: **Couldn’t load this
      history.** with **Try again**.
    - [ ] Compare with the same test on the iPhone (tap the 2k line): same current best, same gain, same list.
12. **A post tile opens the post.** On a rower's page click a photo square under **Posts**.
    - [ ] The address becomes `/coach/rowers/<id>/post/<session id>`. The page shows the workout's name (or **Training**),
      the day, the rower's name and initials, then the photos with dots under them when there are several.
    - [ ] Swipe sideways with the trackpad, or use the arrows, to move between photos: every screen of every piece in
      workout order, then any extra photos. A small selfie sits on the photo when there is one; click it to swap it with
      the first photo.
    - [ ] Click a photo: it opens larger. Left and right arrow keys move between photos, click the picture to zoom in and out,
      **Close** or Escape leaves.
    - [ ] A test post starts with a purple card: **2k test**, the time, **Personal best** if it is one, and a line like
      **3rd overall, 1st novice women**.
    - [ ] **SESSION TOTAL** with the metres, the time, the average split with **/500m**, an **EDITED** tag when a number
      was changed after the photos were read (or **Logged later** for a post without photos), and **Posted Thu 3 Dec 2026
      at 18:42**.
    - [ ] **SPLIT BREAKDOWN** with the number of pieces: each piece's photo, its name (**WARMUP**, the workout's name for the
      main piece, **COOLDOWN**), metres, time, split and rate (**r18**; a dash when there is none). An interval piece has
      its reps underneath (#, Time, Metres, /500m, Rate) with the fastest split in purple, and only when every rep is
      there. Click the heading to fold it.
    - [ ] Reactions as emoji with counts when there are any (nothing to add one). The caption, **with Ben and Cat** when
      they trained with others, then **COMMENTS**: **No comments yet.**, or the last three with **View all N**. There is no
      box to write a comment, and a line says **You can see this as their coach. Only people they share it with can comment
      or react.**
    - [ ] Click a private rower's post in a club you coach (or paste another club's post id after `/post/`): **This post
      isn’t available.** when the database hides it.
    - [ ] Compare with the same post on the iPhone: same photos, totals, pieces, reps, reactions and comments.
13. **The list waits for the predictions.** Reload the Rowers page.
    - [ ] Under the title you see **Working out predictions…** and no cards (and no page beside) until the predictions are in;
      then the first rower appears at once with its predicted time, with no card changing afterwards. If the predictions
      fail, the list shows with a red line saying so.
14. **The day moves on.** Leave the Rowers page open overnight (or change the computer's clock past midnight), then click
    back to its browser tab.
    - [ ] The list reloads and **This week** is the new day's week. Also, **Try again** after a failed load works out the
      day as of that moment.
15. **Without details.** If the rower's age and weight can't be read (the iPhone shows none either), the page shows with no
    **Age** or kg chips and no red message.

**Squads.** Click the **Squads** button beside the title.
   - [ ] It opens the Club page at **Squads** (5.2).

### 3.6 Compare

No migration. Use a club with rowers in at least two groups (senior men, senior women, novice men, novice women), one cox,
one rower without an iPhone (no erg posts), a set workout in the last four weeks that some rowers posted for (ideally one
who rowed only part of it), and at least one term in Club → Season.

1. Click **Compare** in the side bar (a window at least 1,024 pixels wide).
   - [ ] The title is **Compare** with **Every rower in one table · sort any column · tick rowers to compare or crew**
     under it, and on the right three buttons **4 weeks · This term · Your dates**, with **4 weeks** chosen.
   - [ ] While the page loads it says **Loading…**; the table then shows straight away with **…** in the **2k** and
     **Improved** columns and **Working out predictions…** above it (and in the chart). A moment later the **…** fill in.
2. **The table.** Check each column against the rower's own page and the iPhone.
   - [ ] **Rower**: a coloured dot for their group and the name. Click a name: the rower's page opens. Go back.
   - [ ] **2k**: their predicted 2k (for example **7:01**), or a test time with a purple **Test** tag when they did a 2k
     test after their last erg post. A cox says **Cox**. The rower without an iPhone says **No erg posts** and **Add a test
     score**.
   - [ ] **Improved**: the change in their predicted 2k split over the period, for example **−1.0 s** in green (faster by
     0.3 s or more) or **+0.3 s** in amber. A cox says **Cox**, the rower without an iPhone **No erg posts**, never blank.
   - [ ] **Attendance**: a percentage; under 70% it sits on an amber patch. It matches the rower's page counted over the
     same four weeks.
   - [ ] **Volume**: their erg kilometres in the period with one decimal (**52.0 km**); nobody with none shows a blank
     (**0.0 km**).
   - [ ] The last column is named after the latest set workout and its day (for example **3 × 2k · Thu**). Each cell is
     the rower's average split over the reps they rowed (total time over total distance), and **2 of 3** beside it for a
     rower who rowed only some reps. A dash for anyone who didn't post for it.
3. **Sorting.** Click each heading in turn: **Rower, 2k, Improved, Attendance, Volume** and the set workout.
   - [ ] An arrow shows beside the heading; the rows reorder (2k fastest first, Improved most faster first). Click the same
     heading again: the order turns round.
   - [ ] Rows with no number in that column (**Cox**, **No erg posts**, a dash) stay at the bottom both ways. In the set
     workout column, the **2 of 3** rower comes after everyone who rowed it all.
   - [ ] Reload, click **2k** at once while the cells still say **…**: the rows don't jump about when the numbers arrive
     (they go into order once).
4. **Improved, opened.** Click a green or amber Improved number.
   - [ ] A line opens under the row: **Where <name>’s Improved came from: best split early in the period against late in
     it**, then each distance or time rowed in both halves (for example **2k −3.0 s**), or a line saying none was rowed in
     both halves. Click the number again: it closes.
5. **Choose the period.**
   - [ ] **This term**: the numbers change to the term so far (the term's first day to today). With no term in Club →
     Season it says **Your club has no term yet. Add one in Club → Season.** with a link to Club.
   - [ ] **Your dates**: **From** and **To** boxes appear. Pick a From after To: **Choose a first day on or before the
     last.** Pick a From after today: **The first day can’t be after today.** Pick a To after today: the page counts to
     today and says **Counted to today, <day>: nothing after today is in yet.**
   - [ ] Switch quickly between **4 weeks** and **This term** several times: the table always shows the numbers of the
     button that is chosen, never the previous one's.
   - [ ] **Squad**: pick a squad; only its rowers stay, in the table and on the chart. **All squads** brings everyone back.
6. **Tick rowers.** Tick two rowers (click anywhere in the tick's cell, not only the small box).
   - [ ] Their rows turn faintly blue and **2 ticked** shows under the table with **Crew a boat with these**, **Message
     them** and **Clear**.
   - [ ] **Crew a boat with these**: a new water session form opens (address `/coach/boats/new?with=…`); make the session
     and add a boat: the two rowers are at the top of the picker. Go back to Compare.
   - [ ] **Message them**: WhatsApp (or WhatsApp Web) opens in a new tab with **Hi Ann and Ben,** written and asks which
     chat to send it to. Nothing is sent until you pick a chat and press send.
   - [ ] **Clear**: no one is ticked, **0 ticked**.
   - [ ] From a rower's page, **Compare this rower** opens Compare with that rower already ticked.
7. **The compare chart.**
   - [ ] **Across** and **Up** each offer **Attendance, Erg volume, 2k speed, Getting faster, Set workout**. The one chosen
     on the other axis is greyed out and can't be picked.
   - [ ] Try every pair (20 in all, for example Attendance × Getting faster, Erg volume × 2k speed, Set workout ×
     Attendance): each shows one dot per rower in their group's colour with their first name beside it.
   - [ ] Only **Attendance × Getting faster** (either way round) shows the dashed lines and the four corner names: **Coming
     and getting faster** (green), **Getting faster, missing practice**, **Coming but not getting faster** and **Push:
     missing and not faster** (amber). A rower's corner matches their table colours (70% attendance, 0.3 s faster).
   - [ ] Under the chart: the group names with their colours, **Ringed = ticked.**, and **Left off:** with each rower who
     isn't on it and why (cox, no erg posts, no showable prediction, no set workout result).
   - [ ] Click a dot: that rower is ticked in the table and the dot grows with a blue ring; click it again to untick.
     Press Tab to reach the dots and Enter to tick.
8. **Over time.** With two or three rowers ticked:
   - [ ] One line each across the period, faster higher, each line ending with the rower's first name and their latest
     predicted time (for example **Ann 7:01**). Days under the ends. Tab reaches each point and reads the rower, day and
     time. With nobody ticked it says **Tick rowers in the table to see their predicted 2k across the period.**
9. **Pieces.** With the ticked rowers including some who posted for a set workout:
   - [ ] One table per set workout in the period (newest first) with its name and day, a column per rep (**1 · 2,000m,
     2 · 2,000m…**) and each ticked rower's split per rep; **Not posted** for a ticked rower who didn't post; a dash for a
     rep not rowed.
10. **No erg posts → Add a test score.** Click **Add a test score** in the row of the rower without an iPhone.
    - [ ] The address becomes `/coach/rowers/<id>/test/new` and the **Add a test score** form opens over the rower's
      page (section 3.7).
11. **Errors.** Turn the network off in the browser's developer tools and reload Compare.
    - [ ] **Couldn’t load your rowers.** with the reason and **Try again**. Turn the network on and click it: the table
      appears.
    - [ ] With the network off, click **This term** on a freshly loaded page: **Couldn’t load your club’s terms.** with
      **Try again** (never **no term yet**).
12. **At 1,024 pixels.** Make the window about 1,024 pixels wide.
    - [ ] The table scrolls sideways inside its card when it doesn't fit; the chart, Over time and Pieces fit the width
      and their text stays readable (about the size of the table's small text).
13. **iPad.** Open Compare on an iPad, held sideways and then upright.
    - [ ] Tapping a tick's cell ticks the rower; tapping a dot ticks it (no need to hit it exactly); the chart text is
      readable; the period buttons and the **Across / Up** buttons are easy to tap.
14. **Dark and light.** Switch the computer between dark and light mode: the group colours, the green and amber numbers,
    the amber attendance patch and the chart stay readable in both.


**Added beyond the board: keep or drop?**
- The set workout column is one workout for everyone: the latest in the period with any result. A rower's result is their
  true average split, total time over total distance of the reps they rowed (so a long rep counts more than a short one),
  with **2 of 3** beside it when they rowed only some reps; those sort after full results.
- **Over time** and **Pieces** (in the spec, not drawn on the board) sit under the chart.
- **Set workout** is also offered as a chart measure (the spec's "any two measures").
- The **Left off** line under the chart, and **Counted to today** for a To date after today.
- Ticked dots have a blue ring (the board's was white); the default order is by name, not by Improved.

### 3.7 Add a test score

Needs migration 3.0 run on staging first (it adds `coach_set_declared_best`, `coach_delete_declared_best` and the
"Entered by" mark). Without it Save shows a database error and the list under **Tests** is missing. For the phone part
you need a rower with an iPhone whose **gender** is set in their profile (the board only marks ENTERED then), and a
club test (Club → Challenges and tests → New test) to try a club test.

1. **Open the form from the rower's page.** Rowers → click a rower. Under the **Tests** card click **Add a test score**.
   - [ ] A box opens over the page with **Test**, **Time**, **Date**, Cancel and Save. The cursor is already in it.
   - [ ] **Test** lists 2k, 5k, 6k, 30′ and then your club's tests, if any.
   - [ ] **Date** says today. Try typing tomorrow's date: Save goes grey. Try 31 December 1999: Save goes grey.
   - [ ] Press **Tab** many times: the cursor goes round Cancel, Test, Time, Date, Save and never reaches the page behind.
     **Shift+Tab** goes round the other way.
2. **Type a time.** Pick **2k**, click **Time** and type `7052`.
   - [ ] It reads 7:05.2 as you type (digits only, the colon put in for you). Letters don't appear.
   - [ ] Save is grey until there is a time.
3. **Save.** Click **Save**.
   - [ ] The box closes and the rower's page comes back. For a moment it says **Working out predictions…**, then the
     rower's predicted 2k has changed (it counts the new score).
   - [ ] A new card **Scores entered by coaches** shows 2k, the date, **Entered by a coach**, 7:05.2 and **Delete**.
   - [ ] The score is **not** marked **PB** in Tests (a typed-in score is never a PB).
4. **A timed test.** Add a test score again and pick **30′**.
   - [ ] **Time** is replaced by **Metres**. Type `7500`: it reads 7,500. Save: the list shows 30′ and 7,500m.
5. **A club test.** Add a test score and pick a club test (make one in Club first with a distance such as 3,000 m, and
   another that is a time such as 20 minutes). A distance test asks for a time; a timed test asks for metres. Under the
   heading the form says what will happen.
   - [ ] For the 3,000 m test it says **Added to <first name>’s bests and counted in their prediction. Not on a test
     board. To replace it, delete the old score first.** Save one: it appears in **Scores entered by coaches**.
   - [ ] For the 20 minute test, type 5000 metres: **This will count as their 5k.** appears under Metres, and the
     heading says the score goes on the test board and replaces their best for the test. Type 4800: the warning goes.
6. **Same test again.**
   - [ ] Add a 2k again with a different time: there is still only one 2k in the list, with the new time. A 30′ score is
     untouched.
   - [ ] Add the 3,000 m club test again with another time: you now have two 3,000 m scores (a club test with no
     standard test is added, never replaced). Delete the old one first if you want one.
7. **Leaving with changes.** Open the form, type a time, then press **Escape**.
   - [ ] A box asks **Leave without saving?**. Cancel keeps the form and the time; OK closes it. With nothing typed
     (even if you changed the test or date), Escape and **Cancel** close it straight away. The browser's Back button with
     a time typed asks too, and so does closing the browser tab (the browser's own warning). Click the page behind the
     form, then press Escape: it still closes; Tab never leaves the form. After Save it closes without asking.
8. **An error.** Turn the network off in the developer tools, type a time and click Save.
   - [ ] The message appears under Save, the form stays with what you typed. Turn the network on and Save again: it works.
9. **From Compare.** Compare → the row of a rower with no erg posts → **Add a test score**.
   - [ ] The same form opens over that rower's page. After Save, go back to Compare: their 2k now shows the typed time
     with **Test** beside it.
10. **Delete.** On the rower's page click **Delete** beside a coach-entered score.
    - [ ] It asks first. A score on a test board says **It comes off the test board and their prediction.**; the 3,000 m
      club score says **It comes out of their bests and their prediction.** Cancel does nothing. OK removes it and the
      prediction is worked out again. A score from another year shows the year (for example 14 Sep 2025).
11. **A rower you don't coach.** Not testable in the browser; the database refuses with **You can only add scores for
    rowers you coach.** (covered by the migration's own checks).
12. **On the iPhone.** Add a 2k for a rower who has the app and a gender set. On their phone open Settings → Your bests.
    - [ ] The 2k shows the line **Entered by your coach**. The Rankings 2k test board shows them marked **ENTERED**.
    - [ ] Back on the web, delete the score: on the phone, after reopening Your bests, it's gone from the board too.
13. **Needs you.** The **No erg posts** line's **Add a test score** opens this same form (see 3.8).

### 3.8 Progress in Needs you

Needs you now has the two progress lines and the **Getting faster** total. Pick a club with some rowers who have posted
erg sessions for a few weeks, some who haven't, and a cox (Club → Members: set one rower's side to Cox).

1. **Open Needs you** (the home) and watch the first seconds.
   - [ ] Under the header it says **Working out who isn’t getting faster…** and the **Getting faster** card says
     **Working out predictions…**. The **Not improving** chip shows **…**. The week's lines are already there, and the
     boat lines (they come last in the list) too.
   - [ ] When the predictions are done the note goes, the card shows a number such as **5 of 12** with
     **4 wks · −0.3 s/500m or better**, and the **Not improving** chip shows its count.
2. **No faster in 4 weeks.** Click **Not improving**.
   - [ ] A rower whose predicted 2k split is no better than 0.3 s/500m faster than four weeks ago reads
     **No faster in 4 weeks (+0.4 s/500m)** (a real minus sign for a smaller gain, such as **−0.2 s/500m**). Click the line
     to open its facts.
   - [ ] **See pieces** opens Compare with that rower already ticked, scrolled down to **Pieces**.
   - [ ] On Compare (4 weeks) the same rower's **Improved** cell says the same number. Try a rower close to the line
     (−0.3 or −0.2): Needs you lists them only when Compare's cell is amber.
3. **No erg posts.** In the same chip find a rower with no erg session in 90 days and no typed-in best.
   - [ ] A rower who has only a test score or a typed-in best and no erg post in the last 4 weeks never gets **No
     faster**, and has **No erg posts** only if they have neither a session in 90 days nor a typed-in best.
   - [ ] The line reads **No erg posts**; **Add a test score** opens the test score form for that rower (3.7).
   - [ ] Save a score for them, go back to Needs you: the line is gone (after the page refreshes, at most half a minute
     or on reload).
   - [ ] The two lines never appear together for one rower. Compare's own **No erg posts** cell looks back from its period's
     start, so it can differ from Needs you for a rower whose last session was 3 to 4 months ago.
   - [ ] The cox never has a line, and is not counted in **Getting faster**.
4. **Getting faster card.** Click it.
   - [ ] It sets the filter to **Not improving** (click it again to show all). The number is rowers at or under −0.3
     s/500m, out of rowers who have a prediction at both ends.
5. **✓ and Undo.** Click **✓** on a progress line.
   - [ ] It clears for today like the others (**Done today: 1 · Undo**); after a reload it is still cleared; tomorrow it
     comes back if it is still true.
6. **A failure never reads as all fine.**
   1. Open the browser's developer tools (F12, or Option+Cmd+I on a Mac) and click **Network**.
   2. Reload Needs you once so the requests appear. Type `declared_bests` in the filter box.
   3. Right-click the `declared_bests` request → **Block request URL**. Reload the page.
   - [ ] A red note says **Test scores couldn’t be read, so No erg posts is hidden.** No **No erg posts** line shows;
     the week, boat and **No faster** lines are unchanged.
   4. Remove the block (right-click → **Unblock**), then repeat 2 and 3 with `profiles` instead and reload.
   - [ ] The note says **Couldn’t work out who isn’t getting faster or has no erg posts.** with the reason, the
     **Not improving** chip shows **–** (not 0), the card says **Couldn’t be worked out**, and the week and boat lines
     are still there. Unblock the request when done.
7. **iPad.** Open Needs you on the iPad.
   - [ ] The card and the lines fit; **See pieces** and **Add a test score** are at least 44 px tall.

### 3.9 Phase 3 cross-checks

1. **Compare against the coach's iPhone** for three rowers (a fast improver, a steady one, one who has posted little).
   On the iPhone: coach version → **Rowers** → the rower's name. The top card has the predicted 2k (labelled **pred.** with
   its range), **km this week** and sessions; further down is **Attendance · N weeks** with "X of Y".
   On the web: sidebar → **Compare**.
   - [ ] With **4 weeks** picked, **2k** matches the predicted 2k on the iPhone card (or the typed test, marked **Test**).
   - [ ] Pick **Your dates**, From = the first day of the iPhone's **Attendance · N weeks** span, To = today: Compare's
     **Attendance** matches the iPhone's "X of Y".
   - [ ] Pick **Your dates**, From = this week's first day, To = today: Compare's **Volume** matches the iPhone's **km this
     week** (the iPhone has no four-week volume figure to compare).
2. **Enter a score and see it on the board and the phone.** Rowers → a rower with the iPhone app and a gender set →
   **Add a test score**, a 2k of 7:05.2, Save.
   - [ ] On the iPhone, Rankings → the 2k test board shows that rower marked **ENTERED**.
   - [ ] On the rower's iPhone, Settings → Your bests shows the 2k with **Entered by your coach**.
   - [ ] Delete the score on the web: it goes from the board and from Your bests (reopen the screen on the phone).
3. **Needs you and Compare agree.** Every **No faster in 4 weeks** line is amber in Compare's **Improved** column and every
   rower green there (−0.3 or better) is counted in **Getting faster**.

**Added beyond the iPhone / the board for Phase 3: keep or drop?**
- **PB history and the read-only post view** on a rower's page (the iPhone opens both; added for parity in 3.4).
- **Set workout** column: one workout for everyone, a true average split (total time over total distance), and **2 of 3**
  when only some reps were rowed (sorted after full results).
- **Colour by group** on Compare's dots (the approved board), not by squad.
- **Message them on WhatsApp** under the table: opens WhatsApp with the ticked rowers' first names, as **Remind all** does.
- **Add a test score**: for a club test with no standard test the dialog says it is not on a test board and to delete the
  old score to replace it (the database adds, never replaces, those).
- Needs you's **See pieces** opens Compare scrolled to Pieces (the page has no hidden Pieces panel to open).

## 4. Phase 4: workouts

### 4.2 Workouts and the land session editor

You need the laptop (a window at least 1,024 px wide) and the coach's iPhone signed in as the same coach, with the app open.
Use a club that has rowers in at least two squads.

1. **The list.** On the laptop open rowingpals.com/coach and sign in. Click **Workouts** in the sidebar.
   - [ ] The page heading is **Workouts** with a **New land session** button top right.
   - [ ] Workouts set earlier are listed under **Today**, **Upcoming** and **Past** (a heading only shows when it has
     workouts), and each card shows the day and time, a small **UT2** (or other zone) tag or **Test**, the title, who it is
     for, and **Completed N of M** with a bar. The bar turns green when everyone has done it.
   - [ ] Today's card has **Open notepad** on it, and cards under Past or Upcoming do not.
   - [ ] **Notebook** shows beside **Past**. **Open notepad** opens that workout's notepad and **Notebook** opens the
     Notebook (both checked in 4.4).
   - [ ] On the laptop the first workout opens in the right-hand column beside the list. Narrow the window below 1,024 px:
     the list goes full width, a card opens on its own with a **Back** button.
2. **Set a land session.** Click **New land session**.
   - [ ] The right column shows **New land session**, **Pieces** with **+ Add piece**, then Title, Date, Time, Zone, For,
     **Test day** and **Notes for rowers**. **Set** is top right, greyed out, with the line **Add a piece, or give the
     session a title.** under the form.
   1. Click **+ Add piece**. Leave **Distance** chosen, click the **Distance** box and type 500. Click **More reps** three
      times so Reps reads 4. Click **Rest** and type 1 0 0: it reads **1:00** as you type (the colon is put in for you).
      Click the **From** rate box and type 30, then **To** and type 32. Look at **Split**: it says **Auto** in grey.
   - [ ] Click **Done**. The piece shows as **500m × 4** with **Rest 1:00 · rate 30–32** beside it. Under Title the grey
     suggestion reads **4 × 500m** (the title is written from the pieces).
   2. Click **+ Add piece** again, click **Time**, type 2 0 0 0 into **Time** (it reads **20:00**), set **Reps** to 1, click
      **Split** and type 1 4 5 (it reads **1:45**). Click **Done**.
   - [ ] Title's grey suggestion is now **4 × 500m + 1 × 20:00**. Type your own title, **Test title**, in Title: it replaces
     the suggestion. Clear the box again: the suggestion comes back.
   3. Click the 500m piece to reopen it, click **Remove piece**.
   - [ ] The piece goes, and the other stays.
   4. Pick **Date** as tomorrow. Next to **Time** click **Add**: it fills **06:30**; change it to 07:15. Click the **×**
      beside it.
   - [ ] **×** puts the row back to **Add** (no set time); click **Add** again and set **07:15** for the rest of the test.
   5. Click the **Zone** list and choose **UT1**.
   6. Under **For**, click **Squads**, then click one squad.
   - [ ] The **For** row names the squad, and the line under the card reads **N rowers get “New workout from your coach”.**,
     N being the squad's rowers who row (click a second squad: N goes up by the new squad's rowers; click both off: **Set**
     is greyed with **Choose at least one squad.**).
   7. Click **Rowers**, click two rowers by name.
   - [ ] The **For** row reads **A and B** (their names) and the line reads **2 rowers get …**. Click **Whole club**: the
     line counts every rower in the club.
   8. Tick **Test day**.
   - [ ] **Zone** disappears and a **Test** list appears; **Set** is greyed with **Choose the test.**. Choose **2k**.
     Title's suggestion reads **4 × 500m + 1 × 20:00** (the pieces win while there are pieces). Untick **Test day**:
     **Zone** is back, still **UT1**.
   9. Click **Notes for rowers** and type "Bring water".
   - [ ] Click **Set**. The right column goes back to the list and the new workout is under **Upcoming**, dated tomorrow at
     07:15, with the zone tag **UT1**.
3. **On the iPhone.** On the rower's iPhone (one the workout was for) the alert **New workout from your coach** arrives,
   and Home shows the workout for tomorrow.
   - [ ] A rower the workout was not for gets no alert and does not see it.
4. **Edit without alerting.** On the laptop click the workout's card, then **Edit**.
   - [ ] The editor reads **Edit land session**, **Save** top right, every value you set is back (the title field empty
     with the suggestion in grey, the time **07:15**, the zone, the notes, the same rowers or squad), and the line under
     the card reads **Saving changes doesn’t alert anyone again.**
   1. Change **Zone** to **AT**, then click a different page in the sidebar without saving.
   - [ ] A box asks **Leave without saving?**. Click **Cancel**, you stay with your change. Close the browser tab: the
     browser's own leave warning appears. Press **Cancel**.
   2. Click **Save**.
   - [ ] You land on the workout's page and the Workouts card shows the new zone **AT**.
   - [ ] **On the iPhone** of a rower it was for: no new **New workout from your coach** alert arrived for the edit (check
     the Notifications tab, and the phone's notification centre), and the workout now shows **AT**.
5. **Errors show under Save.** Open **Edit**, then turn the laptop's Wi-Fi off, click **Save**.
   - [ ] A red message shows under the heading row (the database's own words or the network's), the form keeps everything
     you changed and stays on the page. Turn Wi-Fi back on and click **Save**: it saves.
6. **A piece that can't be read.** Click **+ Add piece**.
   - [ ] Type 50 in **Distance**: a red line says **Enter a distance between 100 and 100,000 m.** and **Done** is greyed.
     Type 2000, then type 9 in **From**: **Invalid rate: enter a rate between 10 and 70.** Type 70 in **From** and 30 in
     **To**: **The first rate is above the second.** Clear both.
   - [ ] In **Split** type 0 3 0: **Enter a split between 1:00 and 5:00.** Clear it back to **Auto** by deleting the digits.
   - [ ] In **Time** (after choosing **Time**), type 1 7 5: it goes red; click elsewhere and the time it had comes back.
7. **Delete asks first.** On a Past card click **Delete**.
   - [ ] A box asks **Delete <title>?** and says it comes off the list and every rower's Feed. Click **Cancel**: the card
     stays. Click **Delete** again, then **Delete** in the box: the card goes. On the iPhone the workout is gone from the
     rowers' Feed after a pull to refresh.
8. **Calendar.** Calendar → **+ New** (or **Add** on a day) → **Land session**.
   - [ ] It opens **New land session** with that day already in **Date**.
9. **iPad.** Open the same page on the iPad held sideways, then upright.
   - [ ] Every button (**Set**, **Save**, **+ Add piece**, **Done**, **Delete**, the rate boxes and chips) is at least 44 px
     tall and nothing needs hovering.
10. **Midnight (optional).** Leave **Workouts** open in a tab past midnight (or set the laptop's clock to 23:59, wait for
    00:00, then switch to another tab and back).
   - [ ] On coming back to the tab, yesterday's **Today** workout has moved under **Past** and has lost **Open notepad**,
     and tomorrow's workout is now under **Today**.

**Added beyond the iPhone / the board for 4.2: keep or drop?**
- **Delete** is a red button on each card (the iPhone swipes the card), and Delete also sits on the workout's page.
- **Try again** on a failed list or editor load.
- The workout's own page was only **Edit** and **Delete** in 4.2; 4.3's results page replaces it (below).

### 4.3 Results and Share workout

You need a workout whose day has passed with at least three rowers it was for: one who has posted every rep with **Link
this session** on, one who posted some reps, and one who posted nothing. Set one up on the iPhone if you have none.

1. **The page.** Click **Workouts** in the sidebar, then click that workout's card.
   - [ ] The page shows the day and time at the top left, the zone (or **Test**) at the top right, the title, a line
     with who it is for, then (if the pieces have them) **rest** and **rate**, and your notes for rowers.
   - [ ] Three figures sit under it: **done**, **partly** and **absent** (on a workout that is today or later the third
     reads **not yet**).
   - [ ] Below are four buttons: **Share workout**, **Edit**, **Open notepad** (it opens the workout's notepad, see 4.4) and **Delete**, then a switch with **All <n>**, **Done** and
     **Absent**.
2. **A row per rower.** Look at **Splits against target** and **− faster · + slower** beside it.
   - [ ] Done rowers are first, then partly (shown as **2 of 4**), then not yet / **Absent**, each group by name. Each row
     has the rower's initials, their name, and **Target 1:42.0 /500m · rate 26–28**.
   - [ ] A rower who posted nothing has no cells, only **Absent**.
   - [ ] On the laptop every rep of a rower is in **one row**, side by side (with a sideways scroll if there are too many
     for the width; click in the row and use the left and right arrow keys). Narrow the window below 1,024 px: the cells wrap into three columns, as on the phone.
3. **Against target.** Look at a rower's cells.
   - [ ] Each cell shows the rep's split to the tenth (**1:41.0**) and under it how far from target: **−1.0** in green when
     faster or on target (**+0.0**), **+1.0** in red when slower. A rep they didn't row is **—**.
   - [ ] Compare one rower on the iPhone (Workouts, the same workout): the same splits, targets and colours.
4. **Auto targets.** Open a workout whose piece has **Split** on **Auto**.
   - [ ] Each rower has their own target, worked out from their predicted 2k today (as on the iPhone): a faster rower's target
     is lower than a slower rower's. A rower with no predicted 2k shows **No target yet: not enough sessions for a
     prediction** and cells with no figure under the split.
   - [ ] While it works the page shows **Working out targets…** and the rows appear after.
5. **Filters.** Press **Done**.
   - [ ] Only done rowers stay, and **Showing 1 of <n>.** changes. Press **Absent** (**Not yet** on today's): everyone who
     isn't done stays, partly included. **All <n>** brings everyone back.
6. **Absent after the day.** Open a workout set for today, then one from last week.
   - [ ] Today's says **not yet** and **Not yet**. Last week's says **absent** and **Absent**. (Leave the page open past
     midnight, then switch to another tab and back: today's turns to **absent**.)
6a. **A long workout.** Open a workout with 20 or more reps (for example 20 × 250 m) that a rower has rowed.
   - [ ] That rower's reps are in one row, which scrolls sideways; press Tab until the row is outlined, then the arrow
     keys scroll it. Narrow the window: the cells wrap into three columns and none run off the edge.
7. **Open a rower.** Click a rower's name.
   - [ ] Their page opens (**Rowers**).
8. **Delete asks first.** Click **Delete**.
   - [ ] A box asks **Delete <title>?** and says **It disappears for everyone it was set for. Sessions already linked to it stay, unlinked.** **Cancel** leaves it. **Delete** removes it and you land on the Workouts list.
9. **Errors.** Turn the laptop's Wi-Fi off and click a workout's card.
   - [ ] A red message says **Couldn’t load this workout.** with the reason, and a **Try again** button which works once
     Wi-Fi is back.
10. **Share workout, on the laptop.** Click **Share workout**.
   - [ ] A box shows a dark card: the workout's title, then **<club or squad> · Wed 25 Nov · 06:30 · UT2**, one row per
     piece (**2,000m × 3** with **rate 26–28 · split 1:42 · 5:00 rest** under it), the line **Attendance can be done at
     rowingpals.com/go** and **ROWING PALS**. No rower's name is on it.
   - [ ] Click **Download picture**: a file called **rowing-pals-workout-<date>.png** downloads. Open it: it is 1080
     pixels wide.
   - [ ] On the iPhone open the same workout's **Share** and look at the picture beside the downloaded one: the same
     rows, wording and order, and the same dark colours. (Spacing and line breaks may differ by a pixel or two.)
   - [ ] Click **Copy picture**, then paste into WhatsApp Web: the picture appears, and **Picture copied.** shows. In a
     browser that can't copy pictures the **Copy picture** button isn't shown.
   - [ ] **Close** (or the Esc key) closes the box.
11. **Share workout, on the iPad.** Open the page on the iPad and press **Share workout**, then **Share**.
   - [ ] The iPad's share sheet opens with the picture and the link **https://rowingpals.com/go**. Choose WhatsApp: the
     picture arrives. Open **Share** again and dismiss the sheet without choosing: no red message appears.
12. **A workout for chosen rowers.** Share a workout set for named rowers.
   - [ ] The card names your club, not the rowers.
13. **iPad.** Hold the iPad sideways, then upright.
   - [ ] **Share workout**, **Edit**, **Delete** and the filter buttons are at least 44 px tall, and nothing needs hovering.

**Added beyond the iPhone / the board for 4.3: keep or drop?**
- **Share workout** is a button on the page (the iPhone has an icon top right), and the Share box has **Download picture**
  and **Copy picture** as well as **Share**.
- A rower's row opens their page (the iPhone does the same).
- **Try again** on a failed load, and **Working out targets…** while the targets are worked out.

### 4.4 Notepad and notebook

You need the laptop (a window at least 1,024 px wide), the coach's iPhone signed in as a coach of the same club, and a
workout set for today for at least three rowers, with pieces **500m × 3**, one of them having posted it with **Link this
session** on. A second coach of the club on another laptop or phone helps for step 9.

1. **Open the notepad.** Sidebar → **Workouts** → today's card → **Open notepad**.
   - [ ] The page is headed **Notepad**, with **‹ Workouts** on the left and **Erg order** on the right.
   - [ ] Under it: the workout's title, and a line such as **Mon 14 Dec · 06:30 · Senior men · rest 2:00 · rate 26–28**.
   - [ ] **Scores** shows **split /500m** on its right, then one row per rower (**#**, the short name such as **Ann A.**,
     then a box for each of **1**, **2**, **3**). Rowers come in the saved erg order, then by name.
   - [ ] The rower who posted has their splits in their boxes with a small blue dot before each. Every other box shows **–**.
   - [ ] Under the table: **● from their own post · choose a box to type · scores scanned on the iPhone show here**.
   - [ ] There is **no camera or Scan button** anywhere on the page.
2. **Type a split.** Click the first rower's box under **1**.
   - [ ] A bar appears at the foot of the page with **<name> · piece 1**, **Type it off the monitor.**, **Split** and **Time**
     buttons (**Split** chosen), a **Split** box with **0:00.0** in grey, a **Rate** box, **Sat out**, and **Next · <next
     rower's short name>**. The cursor is already in the Split box.
   1. Type 1 4 4 . 6: it reads **1:44.6** as you type, and the box in the table shows **1:44.6** too.
   2. Click **Rate** and type 27. Press Return (or click **Next · …**).
   - [ ] The box keeps **1:44.6** with no dot, and the bar moves to the next rower on piece 1. A box that already has a
     posted split says **From their own post: 1:44.0. Yours changes only this page.**
3. **Time instead of the split.** On the next box click **Time**, type 1 4 4 . 6 (the time for one 500 m rep, which is
   also its split).
   - [ ] Under the box it says **= 1:44.6 /500m**. Press Return: the table shows **1:44.6**.
   - [ ] On a workout with longer reps the time is divided out: on a 1,000 m rep, 3 2 9 . 2 says **= 1:44.6 /500m**.
4. **Sat out and Clear.**
   - [ ] On a box click **Sat out**: the box shows **out** and the bar moves on. Next skips that rower on that piece.
   - [ ] Click a box you typed, then **Clear**: the box goes back to the rower's own post (with its dot) or **–**.
   - [ ] Type 1 5 into a Split box: it says **That isn’t a split a rower could hold.** in red, and Return shows **Type a split
     between 0:30.0 and 10:00.0.** and saves nothing.
   - [ ] After the last rower on piece 1, the button reads **Next · piece 2** and goes to the first empty box of piece 2.
     When every box is full it reads **Done** and closes the bar. **Close** closes it too.
5. **A timed piece.** Set (or open) a workout of **10:00 × 2** for today and open its notepad.
   - [ ] **Scores** shows **metres · split /500m**. Click a box: the bar has **Split** and **Metres**. Click **Metres**, type
     2830: it says **= 1:46.0 /500m**. Press Return: the box shows **2,830** with **1:46.0** under it.
6. **Many pieces.** Open the notepad of a workout with more than four reps (for example 6 × 500m).
   - [ ] Two buttons, **Summary** (chosen) and **Every piece**. Summary has one line per rower: **Done** (such as **6/6**),
     **Avg**, **Best** and **Fade** (in red when 1.5 s or more slower at the end), and the line **Splits /500m. Fade is the
     last 3 pieces against the first 3. Choose a name for every piece.**
   - [ ] Click a name: every piece opens as tiles; click a tile to type it.
   - [ ] **Every piece** shows the table with a box per piece, which scrolls sideways while the names stay put, and the line
     **Scroll sideways for pieces 1–6. Names stay put.**
7. **A test.** Open the notepad of a 2k test day (set with **Test day** on, no pieces).
   - [ ] A **Test** tag beside the title, and **3 rowers** (or your number) in the line under it.
   - [ ] One line per rower with **Time**, **Split** and **Rate**. Click a time with nothing in it: the bar opens on
     **Time**. Type 6 5 8 . 4 and press Return: Time **6:58.4**, Split **1:44.6**.
   - [ ] Click a name that has a result: it opens. A typed one says **You typed the time. Scan the monitor in the iPhone app
     to add 500m splits.** A posted one shows its 500 m splits as tiles (**500m**, **1,000m**, …) or says the post has none.
   - [ ] The footer says **● from their own post. The club’s 2k board only takes rowers’ own posts; numbers you scan or type
     stay on this page.**
8. **Text, tables and Notes.**
   1. Click **Add text** and type a line. Click **Add table**: a table named **Table** with headings **Rower**, **Technique**,
      **Next time** and two empty rows. Click **+ Row** and **+ Column** (it adds **Column 4**; at five columns **+ Column**
      greys out). Type in a few boxes.
   2. Type in **Notes** at the bottom. Under it: **Only your club’s coaches see this page. None of it counts towards
      anyone’s volume, pieces or PBs.**
   - [ ] Wait a second, then reload the page: everything you typed is still there.
   - [ ] Click **✕** on the text box and the table: they go. Reload: they stay gone.
   - [ ] Type in Notes and at once click **Workouts** in the sidebar: no question; the Workouts page opens a moment later.
     Go back to the notepad: what you typed in Notes is there (it was saved before leaving).
   - [ ] Type in Notes and at once close the tab: the browser asks whether to leave.
   - [ ] Type a split in the bar (don't press Return) and click **Workouts** in the sidebar: **Leave without saving?**
     appears. **Cancel** keeps you on the page with the split still typed.
   - [ ] Click a box and press **Esc**: the bar closes and the box you clicked is outlined (the keys are back on it). Fill
     the last empty box and press **Done**: the bar closes and the keys go back to that box too.
9. **Erg order.** Click **Erg order**.
   - [ ] A box lists the rowers numbered. Click one rower, then another: the first moves to that place. **Done** closes it,
     and the Scores table follows the new order. Next walks down it.
   - [ ] On the iPhone open the same workout's notepad: the same erg order.
   - [ ] **The other way round.** On the iPhone add a text box and a table, type in them and in Notes, and drag a rower to
     another erg. Go back from the notepad (it saves). On the laptop switch to another tab and back: the text, the table,
     Notes and the erg order are the iPhone's.
   - [ ] **Two coaches on the page.** On the laptop and on a second coach's phone or laptop, both type something
     different into Notes within a few seconds of each other and wait. Switch tabs and back on the laptop (pull down on
     the iPhone): both show the Notes of whoever saved last. The page is saved whole, so the last save wins (the iPhone
     works the same way); scores are not affected, as each box saves on its own.
10. **Typed on the web, scanned on the iPhone.** With the same workout's notepad open on the laptop and on the iPhone:
    1. On the laptop type a split for rower A on piece 2.
    2. On the iPhone, pull down to refresh the notepad: rower A's piece 2 shows the split you typed.
    3. On the iPhone press the camera beside rower B and scan their monitor (or a photo of one), and save.
    4. On the laptop switch to another tab and back (the page reloads its scores when you come back to it).
    - [ ] Rower B's boxes show the scanned splits, with no dot (they are the coach's, not the rower's post). On a test page
      clicking rower B's name shows **500m splits read from the monitor on the iPhone. The photo wasn’t kept.** and the tiles.
    - [ ] With a second coach, both type different boxes at the same time: both scores stay (each box saves on its own).
11. **Errors.** Turn the laptop's Wi-Fi off.
    - [ ] Type a split and press Return: the box goes back to what it was and the database's (or the browser's) message shows
      in red under the bar. Turn Wi-Fi on and press Return again: it saves.
    - [ ] With Wi-Fi still off, switch to another tab and back (or, if the notepad already shows an error, press **Try
      again**): **Couldn’t load the notepad.** with the reason and **Try again**. (Don't reload the browser tab: with
      Wi-Fi off the browser shows its own offline page instead of the app.) Turn Wi-Fi on and press **Try again**: the
      notepad loads.
    - [ ] With Wi-Fi off, type in Notes and click **‹ Workouts**: the browser asks **Couldn’t save: <the reason>. Leave
      anyway?** Click **Cancel**: you stay on the notepad, Notes keeps what you typed and the message shows in red. Turn
      Wi-Fi on and click **‹ Workouts** again: it saves and goes. (With Wi-Fi off, **OK** leaves without the Notes.)
    - [ ] Click **‹ Workouts** twice quickly while it's saving: the second click is ignored (one save, one move, no second
      question).
12. **The Notebook.** Sidebar → **Notepad** (or **Workouts** → **Notebook ›**).
    - [ ] The page is headed **Notebook** with a squad picker (**All squads**) on the right, and **Splits** / **Against
      target** under it.
    - [ ] It opens on the newest past workout that has a post, a score or a notepad: the day, the title, and a line such as
      **AT · target 1:42.0 · rate 26–28** (a test says **Test · results on the club board**). Today's and upcoming workouts
      are not pages.
    - [ ] A table: **Rower**, a column per piece and **Avg** (a test: **Time** and **Split**), then a **Squad** line of
      averages. Sat out shows **out**; nothing yet shows **–**. The scores you typed in step 2 show here (once the day has
      passed) and win over the rower's own post.
    - [ ] Under it: **Notes** (if any), then **1 posted · 2 you noted · 1 sat out** (only the parts that aren't nought) and
      **Edit page**, which opens that workout's notepad.
    - [ ] **‹** and **›** turn the page (greyed out at the ends); the dots and **Page 3 of 4 · …** follow.
    - [ ] Click **Against target**: each cell shows how far off the rower's target it was, **−0.4** in green or **+1.2** in red.
      A rower without a predicted 2k shows **–**. Compare one page with the iPhone's Notebook: the same figures.
    - [ ] Pick a squad: only its rowers show, and only workouts any of them were in. Back to **All squads**.
13. **A rower's line.** Click a rower's name on a Notebook page.
    - [ ] Their page: **In the notebook**, **<squads> · last N pages**, and three figures: **N of N sessions**, **avg vs
      target** (green or red) and **fastest piece**.
    - [ ] **Page by page**, newest first: each line has the title (today's ends **· today**), the average and how far off
      target, then the day and zone and the pieces (**1:43.4 · 1:43.5 · –**). Click one: its notepad opens.
    - [ ] Under the list: **Averages are /500m. Choose a session to open its page.** (plus **Today’s session is still being
      written.** when today's is there). Compare with the iPhone (Notebook → the same name): the same figures.
14. **iPad.** Open a notepad on the iPad, held sideways then upright.
    - [ ] Every box, button and field is at least 44 px tall, nothing needs hovering, and the bar stays at the foot of the
      screen above the keyboard while you type.

**Added beyond the iPhone / the board for 4.4: keep or drop?**
- **Return** in the bar does **Next** (the laptop's keyboard has no Next key).
- **Erg order** is tap a rower, then tap their place (the iPhone drags); the box says so.
- **Notepad** in the sidebar opens the Notebook (the iPhone has no notepad tab; a notepad belongs to a workout).
- The notepad reloads its scores when you come back to the tab (the iPhone reloads when you come back to the page, and
  on pull to refresh).
- The words about scanning say **in the iPhone app** (the web has no camera button).
- **‹ Workouts** and **‹ Notebook** back links at the top of the pages.

### 4.5 Phase 4 cross-checks

1. **Set a workout on the web, rowers see it on the iPhone, results fill in.**
   1. On the laptop: **Workouts** → **New land session**. Add a piece **500m × 3**, rest 2:00, rate 26–28, **For** one
      squad, today's date and a time later today. Click **Set**.
   2. On a rower's iPhone in that squad (signed in as the rower): the alert arrives, and the Calendar and Feed show the
      workout with the same title, time, pieces, rate and rest.
   3. On that rower's iPhone, row (or log) three 500 m pieces and post them with **Link this session** on.
   - [ ] On the laptop open the workout's results: that rower is **Done** with three splits against target, and the counts
     at the top say **1 done**.
   - [ ] Open its notepad: that rower's boxes show the posted splits with the blue dot.
   - [ ] On the coach's iPhone, Workouts → the same workout: the same rower is done with the same splits.
2. **A notepad typed on the web and scanned on the iPhone shows on both.**
   1. On the laptop type piece 1 for a rower who hasn't posted.
   2. On the coach's iPhone open the same notepad and scan another rower's monitor for piece 1.
   - [ ] Reload both: both scores are on both, the typed one and the scanned one, neither with a dot.
   - [ ] On the laptop, **Clear** the typed one; reload the iPhone's notepad: it is gone there too.
3. **Edit and delete reach the iPhone.** Edit the workout on the web (change the time) and save.
   - [ ] The rower's iPhone shows the new time, and no second alert arrives for the edit.
   - [ ] Delete a test workout from its card on the web: it goes from the rower's iPhone Calendar and Feed.

**Added beyond the iPhone for Phase 4: keep or drop?**
- The **Delete** button on each workout card in the Workouts list (the iPhone deletes from the workout's own page).
- Everything listed under 4.3 and 4.4 above.

## 5. Phase 5: announcements and the club

### 5.1 Announcements

You need the laptop (a window at least 1,024 px wide), the coach's iPhone signed in as the same coach, and a second iPhone
signed in as a rower in the same club (or the rower's own phone), with the app open on its **Feed**.

1. **The list.** On the laptop open rowingpals.com/coach and sign in. Click **Calendar** in the sidebar.
   - [ ] Under the month, **Announcements** shows **N on rowers’ Feeds** and the same cards as the coach's iPhone Calendar;
     clicking a card opens it in the editor. The section is not there when the club has none.
   - [ ] With Wi-Fi off when the Calendar opens (go to another page and back), the **Announcements** heading shows a red
     **Couldn’t load the announcements.** with the reason and **Try again**. Turn Wi-Fi on and click **Try again**: the cards
     appear (or the section goes, if there are none).
   - [ ] **Add** has an **Announcement** row (after **Mixed session**) that opens a new announcement.

   Now click **Announcements** in the sidebar.
   - [ ] The heading is **Announcements** with **+ New announcement** top right.
   - [ ] Under it a line reads **N on rowers’ Feeds**, and each card shows a megaphone, the heading, and a line such as
     **Sarah Lin · posted Fri 11 Dec · until Fri 18 Dec, 18:20**.
   - [ ] Announcements that came off the Feed in the last two weeks are listed too, paler, with **ended Sat 5 Dec**. Ones
     that ended longer ago are not listed.
   - [ ] On the coach's iPhone, Calendar → **Announcements** lists the same ones with the same lines.
2. **Post one, with an alert.** Click **+ New announcement**.
   - [ ] The right-hand column shows **New announcement**, **Heading**, **The details**, **On the Feed for** (24 hours),
     **Send an alert** (on) and **Post** top right, greyed out. There is no Delete.
   - [ ] Under **On the Feed for** a line reads **Comes off the Feed** with tomorrow's day and the time now, and **It stays in
     the Calendar.**
   1. Click **Heading** and type **Kit order closes Friday**. Click **The details** and type **Sizes to Sam by Friday.**
      The line under **Send an alert** reads **Rowers also get “New announcement: Kit order closes Friday”.**
   2. Click **Heading** and add words after the text until it is longer than 80 characters (a long sentence will do).
   - [ ] A red line reads **Keep the heading to 80 characters.** and **Post** is greyed out. Shorten the heading to
     **Kit order closes Friday** again and it goes.
   3. Click **Post**.
   - [ ] The editor closes, the new announcement is first in the list, and **N on rowers’ Feeds** has gone up by one.
   - [ ] On the rower's iPhone: an alert arrives, **New announcement: Kit order closes Friday**, and the **Feed** shows the
     announcement card with that heading. Tap it: the details **Sizes to Sam by Friday.** show.
3. **Post one without an alert, for 3 days.** Click **+ New announcement**, type the heading **Erg room closed Saturday**,
   click **On the Feed for** and choose **3 days**, and click **Send an alert** to turn it off. Click **Post**.
   - [ ] The line under the heading reads **until** three days from now, at the time you posted.
   - [ ] On the rower's iPhone no alert arrives, but the announcement is on the Feed.
4. **Until….** Click **+ New announcement**, type a heading, choose **Until…**.
   - [ ] A new row **Until** appears with a date and time picker, starting at tomorrow, same time.
   - [ ] Choose a time that has already gone: a red line reads **Choose a time in the future for it to come off the Feed.**
     and **Post** is greyed out. Choose a time next week, 18:20, and click **Post**.
   - [ ] The card reads **until** that day **18:20**, and on the coach's iPhone it shows the same day and time (the
     browser's clock and the phone's are in the same time zone).
5. **Edit one: no second alert.** Click the **Kit order closes Friday** card.
   - [ ] The editor shows **Announcement**, a line **Sarah Lin · posted … · on rowers’ Feeds now**, its heading and details,
     **On the Feed for** reading **Until…** with its own end, **Save** top right, and **Delete announcement** at the foot. There
     is **no Send an alert** row.
   1. Change the heading to **Kit order closes Saturday** and click **Save**.
   - [ ] The editor closes and the list shows the new heading.
   - [ ] On the rower's iPhone the **Feed** card shows the new heading and **no second alert arrives**.
   - [ ] On the coach's iPhone, Calendar → Announcements → the same one: edit it there and save, and no alert arrives from that
     either (the iPhone alerts only when you post).
6. **Take one down early.** Click the **Erg room closed Saturday** card, then change **On the Feed for** to **24 hours** and
   click **Save**.
   - [ ] Its line now says **until** tomorrow at the current time (a quick pick counts from the moment you save).
7. **Delete asks first.** Click a card, click **Delete announcement**.
   - [ ] A box asks **Delete this announcement?** with **It comes off every rower’s Feed straight away.**, **Delete** and
     **Cancel**. Click **Cancel**: nothing changes.
   1. Click **Delete announcement** again and click **Delete**.
   - [ ] The card goes from the list and **N on rowers’ Feeds** goes down by one.
   - [ ] On the rower's iPhone, pull the **Feed** down to refresh: the announcement has gone.
8. **Leaving with changes.** Open an announcement, type a letter into **Heading**, then click **Calendar** in the sidebar.
   - [ ] A box asks **Leave without saving?** Click **Cancel**: you stay. Click Calendar again and **OK**: you leave.
   - [ ] Type a letter into **Heading** and try to close the browser tab: the browser's own leave warning appears.
9. **A page left open.** Post an announcement that ends in about 3 minutes (**Until…**, 3 minutes from now) and leave the
   Announcements page open.
   - [ ] After the time passes (within a minute) its card turns pale and reads **ended …** and **N on rowers’ Feeds** goes
     down by one, without reloading.
10. **Narrow window.** Make the window narrower than 1,024 px.
    - [ ] The list is full width. Clicking a card opens its editor over the list with a **Back** button, and **+ New
      announcement** does the same. After **Post**, **Save** or **Delete** you are back at the list.
11. **Errors.** Switch the laptop's Wi-Fi off, click **Post** on a new announcement.
    - [ ] A red line under the form reads **Couldn’t save the announcement.** with the reason, and the heading and details are
      still there. Switch Wi-Fi on, click **Post** again: it posts.
    - [ ] With Wi-Fi still off, click **Calendar** and then **Announcements** in the sidebar (do not reload the page): it
      reads **Couldn’t load the announcements.** with **Try again**. Switch Wi-Fi on and click **Try again**: the list appears.
12. **Dark and light.** Look at the list and an editor in dark, then in light (the sidebar's **Light / Dark** control, or the
    computer's setting).
    - [ ] Text is readable, the megaphone tile is blue, ended cards are paler, and the button targets are at least 44 px tall.

**Added beyond the iPhone for 5.1: keep or drop?**
- An **Announcement** row in the Calendar's **Add** menu. The iPhone has it in the "+" menu, not in the Calendar's Add; the web has
  no global "+", so it sits here.
- Announcements has a page of its own in the sidebar (the iPhone lists them on the Calendar, which the web does too).
- **Try again** after a failed load of the list or one announcement.
- The list is paler for ended ones with the same line as the iPhone; a card you have open has a blue edge.

### 5.2 Members and squads

You need three accounts in one staging club, each signed in somewhere you can watch: **Owner** (the club's owner and a coach) on
the laptop at rowingpals.com/coach, **Co-owner** (a co-owner who is also a coach) in a second browser (a private window, or another
browser), and **Member** (a plain member who is a coach, made so by the owner) in a third. Have one more rower, **Rhea**, on an
iPhone with no club, who can ask to join; and **Sam** and **Dee**, two more staging rowers with no club, to invite. Rower
names below are examples; use yours. The iPhone cross-check is at the end.

1. **Club page.** As the owner, click **Club** in the sidebar.
   - [ ] The page shows **Club details**, **Squads**, **Members**, **Season**, **Challenges** and **Club tests**, in that order,
     each with its own heading (the first and last two are checked in 5.3).
   - [ ] Under **Members** the first line reads **You are the owner of** and your club's name.
   - [ ] A member who rows has their name as a link: click it and their page opens under **Rowers**. A coach who doesn't row, a
     person asking to join and a person invited show only a name (no link).
   - [ ] The sub-headings are **Join requests · N**, **Invite**, **Invited · N** (only when there are some), **Members · N**
     and **Ownership**.
2. **Join requests.** On Rhea's iPhone, find the club and ask to join (the club must be **Request approval**). On the
   owner's page, click away and back to **Club**, or switch back to the tab.
   - [ ] **Join requests · 1** lists Rhea with her category (**Novice** or **Senior**) and **Decline** and **Accept**, each at
     least 44 px tall.
   1. Click **Decline**.
   - [ ] The row goes and it reads **No pending requests.** On Rhea's iPhone she can ask again.
   2. Ask again on the iPhone and click **Accept**.
   - [ ] Rhea is in **Members · N** as **Member**. On her iPhone she is in the club.
3. **Invite a rower (search).** Click **Invite a rower**.
   - [ ] A box opens with the focus already in **Search rowers**, and the line **They’ll see the invitation under Your crew and can
     join** your club's name **straight away.**
   - [ ] Before you type, rowers are listed alphabetically (up to 40), each with their club or **No club**. Nobody who is already
     in your club is listed, and you are not.
   1. Type **sam**, quickly, and stop.
   - [ ] After a short pause the list narrows to rowers matching the name or @username. Typing **zzzzz** reads **No rowers match
     that name.**
   2. Type **sam** again and click **Invite** beside Sam.
   - [ ] The button turns to **Invited**. Click it again: nothing happens (no second invitation).
   3. Search for **dee**, click **Invite** beside Dee, then click **Done** (or press **Escape**).
   - [ ] The box closes and **Invited · 2** lists Sam and Dee, each **Hasn’t answered yet** with **Withdraw**.
   - [ ] On Sam's iPhone, Your crew shows the invitation.
4. **Withdraw and Invite again.** Click **Withdraw** beside Dee.
   - [ ] Dee goes from the list and her iPhone no longer shows the invitation.
   1. On Sam's iPhone, decline the invitation, then look at the owner's page (switch away and back).
   - [ ] Sam reads **Declined the invitation** (in red, the error colour) with **Clear** and **Invite again**.
   2. Click **Invite again**.
   - [ ] Sam reads **Hasn’t answered yet** again, and the invitation is back on his iPhone.
   3. Decline again, click **Clear**.
   - [ ] Sam goes from the list.
5. **Invite code.**
   - [ ] **Invite code** shows an eight-character code in large type, with **New** and **Copy**.
   1. Click **Copy**.
   - [ ] **Copied.** appears. Paste into a note: it reads **Join** your club **on Rowing Pals: go to Your crew › Find a club to join
     › Have an invite code?, and enter** the code **.**
   2. Click **New**.
   - [ ] A box asks **Make a new invite code?** with **The old code will stop working.**, **New code** and **Cancel**.
     Click **Cancel**: the code does not change.
   3. Click **New** again, then **New code** in the box.
   - [ ] The code changes. Entering the old code on an iPhone says it does not work; the new one does.
   4. In the browser's settings, block clipboard access for the site (or open the page where copying is not allowed), click **Copy**.
   - [ ] A red line reads **Couldn’t copy. Select the code and copy it by hand.** Clicking the code selects all of it.
6. **A member: role and coach.** On the owner's page, click **Manage** beside the plain member.
   - [ ] A box titled **Member** opens, with the name, **Senior · joined** a month and year, **Cancel** and **Done**, and focus inside it.
   - [ ] **Club role** offers **Member**, **Admin** and **Co-owner** (the owner can make co-owners), with the line about what admins
     and co-owners do. **Coaching** has **Make coach** with **Sees every member’s training, sets workouts and takes attendance.**
     and the note that coaching is separate from club roles. **Remove from club** is at the foot.
   1. Choose **Admin**, tick **Make coach**, click **Cancel**.
   - [ ] Nothing changes in the list. (Cancel drops them.)
   2. Click **Manage** again, choose **Admin**, tick **Make coach**, click **Done**.
   - [ ] The row now reads **Admin · Coach**. On that member's iPhone they can accept requests under Manage club, and they now have
     the coach version.
   3. Press **Manage** on yourself.
   - [ ] Only **Make coach** shows (no **Club role**, no **Remove from club**). Close with **Escape**.
7. **Roles by account.** In the co-owner's browser open **Club**.
   - [ ] **Manage** appears on every member, the owner and themselves too. On a member's box, **Club role** offers **Member** and
     **Admin** only (a co-owner cannot make a co-owner). **Make coach** is there. On the owner's row, the box has **Make coach** and
     no **Club role** and no **Remove from club**.
   1. Make the plain member an admin, then back to **Member**.
   - [ ] Each works, and the list updates after each.
   2. In the plain member's browser (a plain member who is a coach, not an admin), open **Club**.
   - [ ] There is no **Join requests**, **Invite** or **Invited**. **Members · N** lists everyone with no **Manage** buttons.
     Under **Membership** only **Leave club** shows, and their own row says **You**.
   3. As the owner make that member an **Admin**, and have them reload **Club**.
   - [ ] They now see **Join requests**, **Invite** and **Manage** only beside members below them (not beside the co-owner or the
     owner); their own row says **You**. Open **Manage** on a plain member: **Make coach** is not there, **Remove from club** is,
     and **Club role** is not there.
8. **Remove asks first.** As the admin, click **Manage** beside a plain member, then **Remove from club**.
   - [ ] A box asks **Remove** the person's name **?** with **Their sessions, metres and PBs stay theirs. They can ask to join
     again.**, **Remove** and **Cancel**. Press **Escape**: only this box closes and the **Member** box stays.
   1. Click **Remove from club** again, then **Remove**.
   - [ ] The person goes from the list; on their iPhone they are out of the club but their sessions are still theirs.
9. **A refusal.** In two browsers as owner and co-owner, have the co-owner open **Manage** on a member and keep it open. As the
   owner, make that member a co-owner. In the co-owner's box choose **Admin** and click **Done**.
   - [ ] A red line under **Members** reads **You can't change that role.** (the database's words) and the list is read again
     showing the member as **Co-owner**.
10. **Hand over ownership.** As the owner, click **Hand over ownership**.
    - [ ] A box titled **Hand over ownership to…** lists every member but you, and **Cancel**.
    1. Choose the co-owner.
    - [ ] A second box asks **Make** their name **the owner?** with **They’ll run the club. You’ll stay on as a co-owner and can
      leave afterwards.**, **Hand over** and **Cancel**.
    2. Click **Hand over**.
    - [ ] Your line reads **You are a co-owner of** the club; **Ownership** has become **Membership** with **Leave club**; the other
      person's row reads **Owner**; and they now see **Hand over ownership** and **Delete club**.
    3. Hand it back the same way.
    - [ ] It works. Then, on a club where you are the only member, **Hand over ownership** is greyed out and the line reads **You’re
      the only member. Delete the club to leave it.**
11. **Leave club.** As the co-owner (not the owner), click **Leave club**.
    - [ ] A box asks **Leave** the club **?** with **Your sessions, metres and PBs stay yours. You can join a club again any time.**
      **Leave** and **Cancel**. Click **Cancel**: nothing happens.
    1. Click **Leave club** and **Leave**.
    - [ ] The page goes to the join-or-create-a-club screen (no error, no blank page). Sign out and in: you land there again.
    - [ ] Joining a club and being made a coach again brings the full app back.
12. **Delete club.** In a spare staging club, as its owner with at least one other member, click **Delete club**.
    - [ ] A box asks **Delete** the club name **?** with **Everyone in it will be left without a club. Their sessions, metres and PBs
      stay theirs. This can’t be undone.**, **Delete club** and **Cancel**. Click **Cancel**: nothing happens.
    1. Click **Delete club** and **Delete club** in the box.
    - [ ] You land on the join-or-create-a-club screen. The other member's iPhone shows them without a club, their sessions kept.
    - [ ] (The iPhone asks nothing more than this box; the web does not ask for the club's name typed in either.)
13. **Squads.** Click **Club**; under **Squads** are the club's squads.
    - [ ] Each squad shows its name, and **N rowers ·** up to three names, alphabetical, then **and N more**, with a **›**. The
      note reads **Rowers can be in more than one squad. Squads are filters and workout targets: coaches still see every rower in
      the club.**
    1. Click **New squad**.
    - [ ] A box titled **New squad** opens with the focus in **Name**, **Members · 0 selected**, **Select all**, and every rower in
      the club listed with a tick box (a coach who doesn't row is not listed). **Save** is greyed out until there is a name.
    2. Type **Juniors**, click **Select all**, then **Select none**, then tick two rowers, and click **Save**.
    - [ ] The box closes and **Juniors** is in the list with **2 rowers ·** their names. On the iPhone: Coaching → Squads shows the
      same, with the same two members.
    3. Click **Juniors**, change the name to **Under 18**, untick one rower, tick another and click **Save**.
    - [ ] The list shows **Under 18** and the new members. Click it, change nothing, click **Save**: it closes and nothing is
      different.
    4. Create a second squad also called **Under 18**.
    - [ ] A red line under the rowers reads **Your club already has a squad called that.** Your name and ticks are still there.
      Change the name to **Novices** and click **Save**: it works.
    5. Click **Novices**, click **Delete squad**.
    - [ ] A box asks **Delete Novices?** with **Its rowers stay in the club and in any other squads.**, **Delete** and **Cancel**.
      **Cancel** closes only that box. Click **Delete squad** and **Delete**: the squad goes; the rowers are all still in **Rowers**.
    6. As the member account who is a coach but not an admin, open **Club** and make a squad.
    - [ ] It works (the database lets coaches manage squads). As someone who is not a coach, the Club page is not reachable at all.
14. **Squads shortcut.** Click **Rowers** in the sidebar.
    - [ ] A **Squads** button sits at the top right of the page next to **Rowers**. Click it: the Club page opens scrolled to
      **Squads**. (The iPhone has the same button, a people icon, at the top of Rowers.)
15. **Keyboard, narrow window, errors.**
    - [ ] Every box above: focus is inside when it opens, **Tab** stays inside, **Escape** closes it, and focus goes back to the
      button that opened it.
    - [ ] Make the window narrower than 1,024 px: the lists are full width, the boxes fit and scroll if tall, and every button
      is at least 44 px tall.
    - [ ] Switch Wi-Fi off and click **Accept** or **Withdraw**: a red line under that card gives the reason. Switch it on and
      click again: it works. With Wi-Fi off, open **Club** after another page: **Couldn’t load the members.** with **Try again**
      (and the same for squads); **Try again** works once Wi-Fi is on.
    - [ ] Dark and light: the lists, the code and the boxes are readable in both.

**iPhone cross-check for 5.2.** Do the same on the iPhone (Your crew → Manage club, and Coaching → Squads) and compare:
- [ ] The words on the web match: **Join requests · N**, **No pending requests.**, **Declined the invitation**, **Hasn’t answered yet**,
  **Make a new invite code?**, **Make … the owner?**, **Delete …?**, **Remove …?**, **Its rowers stay in the club and in any other
  squads.**
- [ ] The buttons each role sees match: admin (Accept/Decline, Remove for members, no Make coach), co-owner (Make coach, roles up
  to Admin), owner (co-owner role, Hand over ownership, Delete club), everyone else Leave club.
- [ ] A change on the web (a role, a squad) shows on the iPhone, and one on the iPhone shows on the web after you click back to the
  page.

**Added beyond the iPhone for 5.2: keep or drop?**
- The Club page's **Members** is open to a plain member or coach as a read-only list with **Leave club**. On the iPhone, plain
  members see the members and Leave club on Your crew (the club hub), and Manage club is for admins and up; the web has one page
  for both.
- **Copy** copies the invitation wording with the code, in place of the iPhone's share sheet; and a line under it says so. A red
  line shows when the browser will not let the page copy.
- The **Members** section starts with a line **You are the owner of** the club (the iPhone has this on its summary card, which
  is **Club details**, 5.3).
- **Verified club** is written after a club's name in the invite search (the iPhone shows a badge).
- The invite search lists people before you type (as the iPhone does) and also reads again when you come back to the tab (the
  iPhone updates live).
- The **Squads** button on the Rowers page is a text button; the iPhone's is an icon.
- **Cancel** and **Escape** close the member, squad and invite boxes with nothing asked; the iPhone's squad editor does the same.

**Not on the web yet for 5.2:** the iPhone opens a profile from a person asking to join, a person invited, or a coach who doesn't row. The web links only members who row (to their Rowers page); the others are plain names.

### 5.3 Club details, verification, challenges, club tests

You need the same three accounts as 5.2 in one staging club: **Owner** (the owner and a coach), **Co-owner** (a co-owner who is a
coach), **Member** (a plain member who is a coach), each in their own browser. Also have a spare **Admin** who is a coach (make
the Member an admin when told to). The club needs at least two squads (5.2 makes them) and some rowers with erg posts this month.
Keep an iPhone signed in as the Owner (and one signed in as a rower in the club) for the cross-check. Names below are examples.

1. **Club details.** As the owner, click **Club** in the sidebar.
   - [ ] **Club details** is the first section: the club's name in large type (with a small shield and tick, in blue, only if the
     club is verified), its description (or **Your rowing community** if it has none), and small tags: **Approval required** /
     **Open membership** / **Invitation only**, the focus (**All rowing**, **Indoor rowing** or **University crew**) and the
     location if there is one. The same words as Manage club on the iPhone.
   - [ ] **Edit club** is a button under it.
   1. Click **Edit club**.
   - [ ] A box titled **Edit club** opens with the focus in **Club name**, with **Club name**, **Location**, **Who can join**
     (**Anyone can join**, **Request approval**, **Invitation only**), **Club focus** and **Description** already filled in,
     **Cancel** and **Save**, and a line under them that changes with **Who can join** (for example **Only rowers you invite, or who have
     the club's code, can join.**).
   2. Click **Cancel** after changing the location.
   - [ ] Nothing changes on the page.
   3. Click **Edit club**, add a space inside the name (**Tyne  RC**) and type nothing else.
   - [ ] **Save** stays usable: your own name, and a change of capitals or spaces, is never "taken".
   4. Type the name of another club that exists (ask someone for one, or make one on another account), then stop typing.
   - [ ] After a short pause a red line reads **There’s already a club called** the name**. Club names have to be different (capitals
     don’t count), so choose another name.** and **Save** is greyed out. Clear the name: **Save** is greyed out too. Type 61
     characters: the box stops at 60.
   5. Change the name, location, **Who can join** and description, then click **Save**.
   - [ ] The box closes, the section shows the new words, and the sidebar shows the new club name straight away. On the iPhone,
     Manage club shows the same (pull to refresh).
   6. With the iPhone's **Edit club** open on the same club, change something; on the web press **Save** with an older value.
   - [ ] The later save wins (as on the iPhone); no error.
2. **Who sees what (club details).**
   - [ ] As the **Co-owner**: **Edit club** is there. There is no **Verification** (step 3).
   - [ ] As the **Member** (a coach, not an admin) and as an **Admin**: the card shows the club but there is **no Edit club** button.
     (The iPhone's Edit club is for co-owners and the owner.)
3. **Verification (owner only).** As the owner, scroll to **Verification** under **Edit club**.
   - [ ] A card with **Club** (your club's name) and **Status**: **Not verified**, and the line **Verified clubs show a tag beside their
     name everywhere it appears, so people joining know it’s the real club.**
   - [ ] **A note for us · optional** with a box (**Your club’s website, British Rowing code, or your role**), the line **We check that
     the club is real and that you run it, then add the tag. It usually takes a few days.**, and **Apply for verification**.
   - [ ] The Co-owner, the Admin and the Member see **no Verification** at all.
   1. Type 600 characters into the note.
   - [ ] The box stops at 500.
   2. Type **Our site is example.org** and click **Apply for verification**.
   - [ ] **Status** reads **Waiting to be checked** and the line **We’ve got your application. The tag appears by itself once it’s
     approved.** The note box and the button are gone. On the iPhone: Settings → Your club → Verification reads **Waiting**.
   3. Reload the page.
   - [ ] It still reads **Waiting to be checked** (and clicking Apply is impossible: the button is gone).
   4. (You, in the SQL editor) `select decline_club_verification('<club id>');` then reload.
   - [ ] **Status** reads **Not approved**, with **We couldn’t confirm the club this time. You can add more detail and apply again.**
     and the button now reads **Apply again**. Click it: it goes to **Waiting** again.
   5. (You, in the SQL editor) `select approve_club_verification('<club id>');` then reload.
   - [ ] **Status** reads **Verified** in green, with **The tag shows beside** the club **in search, on the club and on every member’s
     profile.**, and the note and button are gone. The small shield and tick (in blue) now follow the club name in **Club details**
     and in **Verification**.
   6. To test the database's own refusals, open the page in two tabs while the club is **Not verified**, and apply in both.
   - [ ] The second tab shows the database's words in red, such as **Your application is already waiting to be looked at.**
4. **Challenges list.** Click **Club**, scroll to **Challenges**.
   - [ ] The challenges sit in the iPhone's groups: **On now** (the one ending soonest first, with **You · 40,000m of 100,000m** and a
     progress bar for your own metres), **Coming up** (the one starting soonest first) and **Finished** (the most recent first). Each
     is a card with its kind (**Personal target**, **Club total** or **Squad vs squad**), **3 days left** / **Starts Sun 20 Dec** /
     **Finished 31 Oct**, its name and a line such as **1 – 30 Nov · 100,000m each**, **… · 2,000,000m together** or **… · 3 squads**.
     A group with nothing in it is missing. With none at all: **No challenges yet. Set one: a personal target, a club total or squad
     against squad, or an erg event like a club 2k day.** (a rower-only coach sees the iPhone's **No challenges yet. Your coaches and club admins set them; they show here and
     on your Feed.**). Compare the groups and words with Rankings → Challenges on the iPhone.
   - [ ] A **New challenge** button, at least 44 px tall, when the database says you can set challenges (the same test that shows **Edit**
     on a challenge page); without it, no button.
   - [ ] Leave the page open past midnight (or change the computer's clock): **days left** and the groups move on by themselves.
5. **A personal target.** Click **New challenge**.
   - [ ] A page **New challenge** with **Set** (greyed out), **Kind** (**Personal target**, **Club total**, **Squad vs squad**),
     **Name**, **Metres each**, **Starts** (today) and **Ends** (29 days later), and the lines **Every rower aims for the same metres by the
     end. Erg metres on the leaderboards count, as in Rankings.** and **Both days count. Every rower in your club is in it; it shows
     in Rankings and on their Feed while it’s on.** The words and defaults match the iPhone's New challenge.
   1. Type **100km in November** as the name.
   - [ ] A red line reads **Set the metres to aim for: 1,000 or more.** and **Set** stays greyed out.
   2. Type **999** in **Metres each**, then **100000**.
   - [ ] With 999 the same red line shows; with 100000 it goes and a note reads **That’s 100,000m (100.0km).** and **Set** works. The
     box takes digits only (letters do nothing) and stops at nine.
   3. Move **Starts** to a day after **Ends**.
   - [ ] **Ends** moves to the same day. **Ends** cannot be set before **Starts**. Set the range to more than a year.
   - [ ] A red line reads **A challenge can last up to a year.** and **Set** is greyed out.
   4. Put the dates back (1 to 30 of this month, or any), click **Set**.
   - [ ] The challenge page opens, showing **Personal target**, the name, the days and **N days left**, and the explanation
     **Everyone aims for 100,000m on the erg. Metres on the leaderboards count, as in Rankings.** On the iPhone: Rankings → Challenges
     (and the Calendar's challenges, as a coach) shows the same challenge, and the rowers see it on their Feed.
6. **Reading a challenge.** On the challenge page:
   - [ ] If you also row in the club, a card **You** with **N m of 100,000m** and a bar (blue); once you pass it the card says **You’ve
     done it** in green and the bar is green. If you do not row, there is no **You** card.
   - [ ] **Rowers** with **N of N done**, every rower in the club ranked by metres (most first, ties by name), a number, the name
     (you read **You**), their metres and a bar; a tick on those who are done; the first place number in the gold colour. Click a
     rower: their page opens under **Rowers**.
   - [ ] The metres match the iPhone's challenge page (compare two rowers' totals), and the same rowers are ranked in the same order.
   - [ ] **Back** (top left) returns to the page you came from; **Edit** (top right) is shown.
7. **A club total.** Make a **Club total** challenge with a target of 2000000.
   - [ ] **Metres together** is the label; the page shows **The club** with **N m of 2,000,000m**, a bar, **Your share: N m** (only if you
     row), and **Who’s rowed it** listing only rowers with metres above 0, with **N rowers**. With nobody it reads **Nobody’s rowed any
     of it yet.**
8. **Squad against squad.** Click **New challenge**, **Kind**: **Squad vs squad**.
   - [ ] **Metres each** disappears and a **Squads** card lists every squad with **N rowers** and a tick box. The line reads **Ranked
     on metres per rower, so a bigger squad doesn’t win by size. Someone in two of them counts for both.**
   1. Type a name, tick one squad.
   - [ ] A red line reads **Choose at least two squads.** and **Set** is greyed out. Tick a second: **Set** works.
   2. Click **Set**.
   - [ ] The page lists the squads ranked on **N m a rower** (a bigger squad does not win by size), with **N m in all · N rowers**,
     and your own squad in blue with **· your squad** if you are in one. Click a squad: its rowers and their metres open; click again:
     they close. Compare the order with the iPhone's.
   3. In a club with only one squad, choose **Squad vs squad**.
   - [ ] The red line reads **Squad against squad needs two squads: make them in Squads first.** and the card reads **Your club has no
     squads yet.** only if there are none (**Coaches, the owner and co-owners make them in Squads.**).
9. **Change and delete.** On a challenge page click **Edit**.
   - [ ] The editor opens with its values; **Save** instead of **Set**; **Delete challenge** in red at the foot, and the line
     **Coaches, the owner, co-owners and admins can set, change and delete challenges.**
   1. Change the name and the end date, then click **Save**.
   - [ ] The challenge page shows the change; the iPhone shows it too. Click **Back** once: you are on **Club**, the list you came from,
     not on the same challenge page again.
   2. Click **Edit**, change the name, then click another item in the sidebar without saving.
   - [ ] The browser asks **Leave without saving?** Stay. Close the tab with a change made: the browser's own warning shows.
   3. Click **Delete challenge**.
   - [ ] A box asks **Delete this challenge?** with **It goes from Rankings and every Feed. Nobody’s metres change.**, **Delete** and
     **Cancel**. Click **Cancel**: nothing happens. Click **Delete challenge** and **Delete**: you land on **Club** and the challenge
     is gone from the list and from the iPhone. Click the browser's Back button: you do not return to the deleted challenge's page.
   4. In a second browser, as the **Member** (a coach), make a challenge.
   - [ ] It works: coaches can set challenges whatever their club role. If the database refuses, its words show in red under the
     form (**Couldn’t save the challenge.** then the reason) and your edits stay.
10. **Challenges on the Calendar.** Click **Calendar**, scroll under the month.
    - [ ] **Challenges and erg events** lists those on now and coming up (not finished ones), soonest start first (erg events are
      in 5.3b), each with its icon, name and a line like **Personal target · 1 – 30 Nov · 3 days left**, and the note **Tap one to see how it’s going, change it or delete it. New
      ones come from Add.** Click one: its page opens.
    - [ ] With no challenge on now or coming up, the whole **Challenges and erg events** section is missing (as on the iPhone).
    - [ ] Click **Add** on a day: a **Challenge** row (after **Announcement**) opens **New challenge**.
11. **Club tests.** Click **Club**, scroll to **Club tests**.
    - [ ] Each club test by its name (**750m**, **3k**, **20min**, **30s**), shortest distance tests first, then the timed ones,
      with **Distance: fastest time ranks first** or **Time: furthest distance ranks first**. With none: **Your club has no tests of its
      own yet.** The line **Every member of your club sees these under Test results next to the nine standard tests.**
    - [ ] As the **Owner**, **Co-owner** and **Admin**: **Add a club test** and a red **Delete** on each test.
    - [ ] As the **Member** (a coach who is not an admin): the tests are listed but there is **no Add a club test** and **no Delete**.
      (On the iPhone, a plain member sees no + tile and no trash button either.)
    1. As the owner, click **Add a club test**.
    - [ ] A box **Add a club test** with **Every member of your club will see it under Test results and can post to it.**, a **Distance**
      / **Time** choice (Distance chosen), a **Distance** box with **m**, the hint **A whole number of metres, e.g. 750 or 3000.**
      and **Add test** (greyed out).
    2. Type **750**.
    - [ ] **Shown as 750m. Results rank by fastest time.** and the button reads **Add 750m test**.
    3. Type **2000**, then **3000** (when a 3k exists), then **50**, then **200000**.
    - [ ] **That's already a standard test.**, **Your club already has a 3k test.**, **A distance test must be between 100m and 100,000m.**
      (twice), each in red with the button greyed out. Digits only, six at most.
    4. Click **Time**.
    - [ ] The box is cleared and reads **Time**, hint **Minutes and seconds, e.g. 20:00 or 0:30.** Type **3 0**: it reads **0:30** (the
      colon put in as you type) and **Shown as 30s. Results rank by furthest distance.** Type **2 0 0 0**: **20:00** and **Shown as 20min.**
      Type **4 0 0**: **4:00** and **That's already a standard test.** Type **5**: **0:05** and **A timed test must be from 10 seconds
      to 120 minutes.** Type **1 7 5**: **That isn't a time: minutes and seconds go up to 59.** in red, button greyed out. Type **2 0 0 0 0 0** (20:00:00): the same message (over 120 minutes).
    5. Type **750** under **Distance** and click **Add 750m test**.
    - [ ] The box closes, **750m** is in the list, and on the iPhone Rankings → Tests shows a **750m** tile (an empty board). As a rower,
      you can post a 750m test.
    6. Add a timed test of **30s**.
    - [ ] It works, and is listed after the distance tests.
    7. Check the database's own refusal. Open the **Club** page in two browser tabs. In the first tab, add a **1500m** test. In the second
       tab (do not refresh it, so its list does not show **1500m** yet), click **Add test**, type **1500** and click **Add 1500m test**.
    - [ ] The second tab shows the database's words in red in the box, such as **Your club already has a 1500m test.**, and the box stays
      open. Close it and click **Delete** beside **1500m** to tidy up.
    8. Click **Delete** beside **750m**.
    - [ ] A box asks **Delete the 750m test?** with **Its leaderboard and every result posted to it are deleted for the whole club. The
      sessions stay on the feed.**, **Delete** and **Cancel**. **Cancel** does nothing. **Delete** removes it from the list and from the
      iPhone (and the results posted to it).
    9. **Add a test score** (Rowers → a rower → Add a test score) lists the club's tests in **Test**.
    - [ ] A test just added appears; a deleted one does not.
12. **Keyboard, narrow window, errors.**
    - [ ] Every box above: focus is inside when it opens, **Tab** stays inside, **Escape** closes it (not while saving), and focus
      returns to the button that opened it.
    - [ ] Under 1,024 px: the sections are full width, the boxes fit and scroll if tall, and every button, tick box and row is at
      least 44 px tall.
    - [ ] Wi-Fi off, open **Club**: each section that failed says **Couldn’t load the …** with **Try again** (club, challenges, club
      tests); **Try again** works once Wi-Fi is on. Click **Save**/**Set**/**Add** with Wi-Fi off: a red line gives the reason and your
      edits stay.
    - [ ] Dark and light: the shield and tick, the bars, ticks and tags are readable in both.

**iPhone cross-check for 5.3.** Do the same on the iPhone (Manage club → Edit club; Settings → Your club → Verification; Rankings →
Challenges and Tests) and compare:
- [ ] Edit club has the same fields and words (**Club name**, **Location**, **Who can join**, **Club focus**, **Description**, and the
  same note under it), and the same rule for a taken name.
- [ ] Verification: the same **Not verified / Waiting to be checked / Not approved / Verified** words and detail lines; the owner's
  note is optional and stops at 500 characters; **Apply for verification** becomes **Apply again** when it was not approved.
- [ ] A challenge set on the web shows on the iPhone with the same kind, name, days, state and standings; a change or delete either way
  shows on the other (the iPhone after pulling to refresh).
- [ ] Add a club test: the same limits and messages; a test made on the web appears on the iPhone and one made on the iPhone appears
  on the web; deleting asks the same question and deletes the results.
- [ ] A plain member (coach) sees no Add a club test on either.

**Added beyond the iPhone for 5.3: keep or drop?**
- A **Challenge** row in the Calendar's **Add** menu, after **Announcement**, with the iPhone's "+" sheet words and its rankings
  icon. The iPhone has Challenge in its "+" sheet; the web menu is the Calendar's **Add**, so the row is here too. (Kept so a coach
  can set a challenge from the Calendar as on the phone.)
- Under each club test, **Distance: fastest time ranks first** or **Time: furthest distance ranks first**. The iPhone has no such
  line; the add box has its **Results rank by…** hints. (Keep or drop?)
- The club's challenges and tests are listed on the **Club** page (challenges in the iPhone's On now, Coming up and Finished groups). The iPhone lists
  challenges in Rankings (which the coach version has no tab for) and club tests on the Tests screen.
- **Club details** shows the club card to every coach, including a plain member. On the iPhone the card is on Manage club (admins and
  up), and members see the club in the hub. Only co-owners and the owner can **Edit club** and only the owner sees **Verification**, as
  on the iPhone.
- **Edit club** is one box with the name included (as the iPhone's Edit club). The iPhone also has a separate **Club name** row in
  Settings for the owner; the web has no second place to rename.
- Metres are always shown as metres (**42,000m**), with the km line only under the target box. The iPhone follows its Rankings
  metres/km setting.
- A club's challenge opens as a page with **Back**, not a pushed screen; **Back** goes to where you came from.

Erg events (the iPhone's Calendar lists them beside challenges, and Rankings has their editor and boards) are in 5.3b below.

### 5.3b Erg events

You need the Owner coach on the laptop (signed in to the web page), an iPhone signed in as the Owner, and an iPhone signed in as a
rower in the same staging club (**Rower**). Names below are examples.

1. **Make an erg event on the web.** Click **Club**, scroll to **Challenges**.
   - [ ] Two buttons, each at least 44 px tall: **New challenge** and **New erg event**. (A coach the database says cannot set them sees
     neither.) With no challenges and no events at all, the line reads **No challenges yet. Set one: a personal target, a club total
     or squad against squad, or an erg event like a club 2k day.**
   1. Click **New erg event**.
   - [ ] The page is titled **New erg event**, with **Set** at the top right (greyed out). **Name** has the hint **Club 2k day**.
     **Distance** and **Time** are two buttons under it with **Distance** chosen, and a **Distance** row ending in **m**, with the note
     **A whole number of metres, e.g. 2000.**
   - [ ] **Starts** is the next whole hour from now and **Ends** is three hours after it, each a date and a time. The note under them
     reads **A piece posted during it, or up to six hours after, can count: the rower turns on “Count for this event” when posting.**
   2. Type **Club 2k day** in **Name**.
   - [ ] A red line reads **Set the distance: 100 to 100,000 metres.** and **Set** stays greyed out. The note under the buttons
     now reads **A 2k. The board ranks by fastest time.** once you type 2000 below. The note under **Starts** and **Ends** now says
     **“Count for Club 2k day”**.
   3. Type 2000 in **Distance**. Try typing letters: they do not appear. Type more than six digits: only six stay.
   - [ ] **Set** turns on. Change **Starts** to a time after **Ends**: **Ends** moves to three hours after the new start.
   4. Click **Time**.
   - [ ] The **Distance** row becomes **Time**, empty, with the note **Minutes and seconds, e.g. 30:00.** and a red line **Set the time: 30
     seconds to 2 hours.** Type 3000: it reads **30:00** (the colon goes in as you type) and the note reads **A 30min. The board ranks
     by furthest distance.** Type **175**: it turns red, a red line reads **That isn’t a time: minutes and seconds go up to 59.** and
     **Set** is greyed out. Click **Distance**, then **Time** again: the time is empty, as the iPhone does.
   5. Click **Distance**, type 2000, and set **Starts** to 09:00 today (or the next hour) and **Ends** to a time **after** now, so the
      event is on now. Set **Ends** two weeks and an hour after **Starts**.
   - [ ] A red line reads **An erg event can last up to two weeks.** and **Set** is greyed out. Move **Ends** back inside two weeks.
   6. Click **Set**.
   - [ ] The event's own page opens (the address ends **/challenges/event/** and a long code). Press **Back**: you are on the Club page.
2. **The event's page.**
   - [ ] A blue tag **Erg event · 2k**, the name in large type, the window (**Sat 7 Nov, 09:00–12:00**, or both days when it crosses
     midnight), and in bold **On until 12:00** (or **Starts Sat 12 Dec 09:00** / **Finished · post a piece rowed in it until 14:00** /
     **Finished Sat 7 Nov**).
   - [ ] If you also row, a card **Row your 2k and post it** with **Post it from the Rowing Pals app as usual. With a 2k as the main piece, the post screen
     offers “Count for Club 2k day”, on already.** A coach who does not row does not see it.
   - [ ] **Board** with **Fastest first** and, while nobody has posted, **No results yet.** (before it starts: **Results show here once
     rowers post their 2k.**). **Edit** is at the top right.
3. **A rower posts a matching piece on the iPhone.** On the **Rower** iPhone, open **Log**, photograph an erg monitor showing a **2000m**
   piece with the **Rower**'s own camera (the same as any test), and on the **Review** screen turn on **Count for Club 2k day**
   (it is already on when the 2k is the main piece), then post.
4. **The board fills.** On the laptop, pull the event's page again (reload).
   - [ ] The **Rower** appears as 1, with their group under the name (**Senior men**, **Novice women** and so on, or **Rower** with none
     set), their time (**7:01.3**) large and their split under it (**1:45.3**), and **1 result**. Click the row: the rower's page opens.
   - [ ] Post a quicker 2k as a second rower: they go above. On a **Time** event the board ranks **furthest distance first** and the large figure is
     the distance (**8,123m**).
   - [ ] Your own row, if you rowed it, is **You** in blue and the line above the board reads **2 results · you’re 2nd**.
   - [ ] A 2k posted outside the window (more than six hours after **Ends**), a private post, and a piece with no monitor photo do not
     appear (the board is the database's, as on the iPhone).
5. **Edit.** Click **Edit** on the event's page.
   - [ ] **Erg event** opens with **Name**, the piece and the times filled in, **Save** at the top right (enabled as soon as it opens,
     as on the iPhone) and **Delete event** as a red row at the foot. Change **Name** to **Club 2k day (rowed)**, then click **Calendar** in
     the sidebar instead of **Save**: a box asks **Leave without saving?**. Cancel, then click **Save**: the event's page shows the new
     name. Press **Back**: you land on the Club page, not on the editor.
   - [ ] Open the event of a **Time** piece: **Time** is chosen and the time shows as **30:00**.
6. **Lists.**
   - [ ] **Club** → **Challenges**: erg events sit in the same groups as challenges. Each is a card with **Erg event · 2k**, **On until
     12:00** (or the **Starts…** / **Finished…** words), the name and the window. **On now** puts what ends soonest first, **Coming up**
     what starts soonest first, **Finished** the most recent first, challenges and events together. Click a card: its page opens.
   - [ ] **Calendar**, under the month: the section is titled **Challenges and erg events**, erg events first (soonest start first), then
     challenges; each event has a flag, its name and **Erg event · 2k · On until 12:00**; finished ones are left out; the note reads **Tap
     one to see how it’s going, change it or delete it. New ones come from Add.**
   - [ ] Click **Add** on a day in the Calendar: **Erg event** (a flag, then **A set piece rowed in a window, like a club 2k day.
     Everyone’s best goes on one board.**) comes after **Challenge**, and opens **New erg event**.
7. **Delete.** Open the event, click **Edit**, click **Delete event**.
   - [ ] A box **Delete this event?** with **Its board goes. The pieces stay on everyone’s profile and Feed.**, **Delete** (red) and
     **Cancel**. **Cancel** closes it and nothing changes. **Delete** takes you to the Club page and the event is gone from it and
     the Calendar.
   - [ ] Open the same event's address directly in a new tab (copy it first) and click **Edit** then **Delete event** then **Delete**:
     you land on the Club page inside the web page, not on a page outside it.
   - [ ] The **Rower**'s 2k is still on their profile and Feed on the iPhone, without the **Count for** tag.
8. **Failures and the database's words.**
   - [ ] Wi-Fi off, open an event: **Couldn’t load the event.** with the reason and **Try again**, which works once Wi-Fi is on. Click **Set** or
     **Save** or **Delete** with Wi-Fi off: **Couldn’t save the event.** / **Couldn’t delete the event.** with the reason in red, and your edits stay.
   - [ ] Sign in as a rower who is not a coach: the event's page has no **Edit** (the database says they cannot set events). The database
     refuses a save made another way with **Only your club’s coaches, owner, co-owners and admins can set erg events.**
   - [ ] A coach who cannot set events (the database says no) and who somehow reaches an event's editor and clicks **Delete event** then
     **Delete** sees nothing happen to the event and lands on the Club page, the same as on the iPhone (the database deletes nothing and
     says nothing).
9. **Look.** [ ] Dark and light, a laptop and an iPad (under 1,024 px): the cards, board rows and form are readable, every control is at
   least 44 px tall, and the numbers line up in the board.

**iPhone cross-check for 5.3b.** Compare with the iPhone (Rankings → Challenges, **New erg event**, an event's page):
- [ ] The same words: **Erg event · 2k**, **On until 12:00**, **Fastest first** / **Furthest first**, **Row your 2k and post it**, **Results show
  here once rowers post their 2k.**, **Delete this event?**, **Its board goes. The pieces stay on everyone’s profile and Feed.**
- [ ] An event made on the web appears on the iPhone with the same window and board; one made on the iPhone appears on the web; an edit or
  delete on either shows on the other (the iPhone after pulling to refresh).
- [ ] The iPhone's board and the web's list the same rowers in the same order with the same times and splits.

**Added beyond the iPhone for 5.3b: keep or drop?**
- An **Erg event** row in the Calendar's **Add** menu, after **Challenge**, with the iPhone's "+" sheet words and its flag icon, the same as
  **Challenge** and **Announcement** (the iPhone has it in its "+" sheet; the web menu is the Calendar's **Add**). (Keep or drop?)
- **New erg event** next to **New challenge** on the Club page (on the iPhone both buttons are at the top of Rankings → Challenges).
- An event's page is a page with **Back** (as a challenge's is), and **Back** from an address opened cold goes to the Club page.
- The window, **On until…** and **Starts…** lines use the browser's own clock and 24-hour times, like the iPhone's in en-GB.
- Distances are always metres (**8,123m**); the iPhone follows its Rankings metres/km setting. Splits are always shown as splits (never watts).
- Two iPhone dashes became colons on the web: **No challenges yet. Set one: a personal target, a club total or squad against squad, or an erg
  event like a club 2k day.** and **A piece posted during it, or up to six hours after, can count: the rower turns on “Count for …” when posting.**
- The card **Row your 2k and post it** says **Post it from the Rowing Pals app as usual.** where the iPhone says **Log it with the + as usual.**
  (the web has no + to log with). Shown, as on the iPhone, only while the event is open for posting and only if you row; the iPhone hides
  its second line after seven days of helper text, the web does not. (Keep or drop?)

### 5.4 Profile and settings

You need the laptop (a window at least 1,024 px wide) signed in to the coach web app, the coach's iPhone signed in as the same coach,
and a small photo of you or anything else on the laptop (a JPEG, PNG or WebP under 20 MB). For the last part you also need a
**throwaway staging account** (see step 7), never your real one.

1. **Open it.** Click your name at the bottom of the left-hand bar.
   - [ ] The page is called **Profile**: your picture (or a circle with your first letter), your name, **Coach · ** and your club's name,
     then **Change photo**, then a card **Edit profile** with **Name**, **Username** (with an @) and **Club**, a **Save** button, and a card
     **Account** with **Log out** and **Delete account** (red).
   - [ ] **Save** is greyed out until you change the name.
   - [ ] There is nothing about alerts or notifications here. Those stay in the iPhone app (**Settings → Notifications**).
2. **Change your name.** Click in **Name**, type a different name (for example add " Test"), click **Save**.
   - [ ] **Save** goes grey again and the name above the form changes. Clear the box completely: **Save** stays grey.
   - [ ] On the iPhone, pull down to refresh the coach's **Profile** (or reopen the app): the new name shows there and in **Settings →
     Edit profile**.
   - [ ] Change the name back the same way. A very long name is accepted (the database has no limit; the iPhone has none either).
   - [ ] With a changed name, click another item in the left-hand bar: a question **Leave without saving?**. **Cancel** keeps you here, **OK** leaves.
     Closing the browser tab with a change unsaved shows the browser's own warning.
2b. **Change your username.** Click in **Username** and type **ab**.
   - [ ] In red: **A username needs at least 3 characters.** and **Save** is grey. Type **my name**: **Use only letters, numbers, full stops and underscores.**
   - [ ] Type a free name (for example your name and a number): after a moment **@name is free.** in green. Type a name another rower has: **That username is taken. Try another.** and **Save** stays grey.
   - [ ] Click **Save** on the free one: the box shows it in lower case without any @ you typed. On the iPhone, **Settings → Edit profile** shows the same
     **@username**, and you can sign in with it. Change it back the same way.
3. **Change your photo.** Click **Change photo** and pick the photo.
   - [ ] The button says **Saving photo…**, then your photo shows in the circle and **Remove photo** (red) appears.
   - [ ] On the iPhone, open **Settings → Edit profile** (or the coach's **Profile**): the same photo shows, cut to a square from the
     middle. Your name on riders' lists and the Feed shows it too, after the iPhone next fetches pictures (reopen the app).
   - [ ] Click **Change photo** again and pick a second, different photo: it replaces the first, on the web and the iPhone.
   - [ ] Click **Change photo** and pick something that isn't a picture (a PDF, a spreadsheet): **That photo couldn’t be read. Try another.** in red
     under the buttons, and your photo stays.
   - [ ] **Remove photo**: the circle goes back to your first letter and **Remove photo** disappears. On the iPhone the photo is gone too.
   - [ ] Wi-Fi off, then **Change photo** with a good photo: the reason in red, and the old photo stays.
4. **Helper text: not on the web.** The iPhone keeps **Settings → Help → Helper text** on that phone only (it is not stored in your account),
   and the web shows no helper text, so there is **no Helper text switch on this page**. It is listed under "Added beyond the iPhone"
   below, as a question for you.
   - [ ] On the iPhone, **Settings → Help → Helper text** still turns the grey hint lines on and off as before.
5. **Log out.** Click **Log out**.
   - [ ] You land on the sign-in page of the web page (rowingpals.com/coach/sign-in). Press the browser's Back button: you do not get
     into the coach pages, you go back to sign-in.
   - [ ] Sign in again: you land on **Needs you**.
   - [ ] The iPhone is still signed in (logging out on the web does not sign the phone out).
6. **Errors.** [ ] Wi-Fi off, reload the **Profile** page: **Couldn’t load your profile.** with the reason and **Try again**, which works once Wi-Fi
   is on. Wi-Fi off, change the name and click **Save**: the reason in red under **Save**, and your typing stays.
7. **Delete account: only on a throwaway account.** Deleting is permanent: your posts, sessions, club membership, everything. **Do not
   do this with your own account or any account you want to keep.**
   - Make the throwaway: on the web sign-up page (rowingpals.com/coach/sign-in then **Create account**) use an email you can get at (a
     plus address of your own, such as yourname+throwaway@gmail.com, works), then finish the steps: username, date of birth, join or create
     a small test club, then **Make me a coach** if asked.
   - [ ] First, on the throwaway's **Profile** page check that the **Name** and **Username** are the throwaway's, not your real account's. If they are not, stop.
   - [ ] On the throwaway, click **Delete account**. A box **Delete your account?** with **This permanently deletes your account and
     everything you’ve posted. This can’t be undone.**, **Delete** (red) and **Cancel**. **Cancel** closes it and nothing happens. The
     **Escape** key closes it too.
   - [ ] Click **Delete account** then **Delete**. The button says **Deleting…**, then you land on the sign-in page.
   - [ ] Sign in with the throwaway's email and password: it is refused (the account is gone). On the iPhone, if you had signed that
     account in, it goes back to the sign-in screen.
8. **Look.** [ ] Dark and light, a laptop and an iPad (under 1,024 px): the page is readable, every button is at least 44 px tall, and
   the page is centred in a column no wider than the other forms.

**iPhone cross-check for 5.4.** Compare with the iPhone (the coach's **Profile**, **Edit profile**, **Settings**):
- [ ] The same words: **Edit profile**, **Name**, **Change photo**, **Remove photo**, **Delete your account?**, **This permanently deletes
  your account and everything you’ve posted. This can’t be undone.**
- [ ] A name or photo set on the web shows on the iPhone, and one set on the iPhone shows on the web after reloading the page.

**Added beyond the iPhone for 5.4: keep or drop?**
- **Club** shown as a read-only row under **Name** and **Username**. (Keep or drop?)
- The photo is checked for type (JPEG, PNG or WebP) and size (under 20 MB) before it is read. The iPhone also runs its on-device photo
  check on a profile picture; a browser has no equivalent, so the web does not. (Keep or drop?)
- **No Helper text switch** (see step 4): the setting lives only on each iPhone, so a web switch could not change anything there. If you want
  one shared setting, it needs a column on your profile and a small change to the iPhone to read it. (Say if you want it.)
- No **Leave club**, **Switch to rowing**, **Squads** or **Attendance totals** rows: they are the Club page's and the side bar's jobs on the web.

### 5.5 Opening it from /go

You need a coach account and a rower account (not a coach), both on staging, and a laptop.

1. Open https://rowingpals.com/go/ and sign in as the **coach**.
   - [ ] At the top of **Your week**, above the heading, there is a boxed **Coach tools** (blue text, centred). The old line
     **Coach tools are in the iPhone app for now.** is gone.
2. Click **Coach tools**.
   - [ ] The whole page reloads and you land on https://rowingpals.com/coach/ (the address bar shows `/coach/`), already signed in, on
     **Needs you**. You are not asked to sign in again.
3. Click **Rower page** at the bottom of the side bar, just above your name.
   - [ ] You are back on **Your week**, still signed in.
4. Sign out of `/go` (**Account**, then **Sign out**), then sign in as the **rower**.
   - [ ] **Your week** has no **Coach tools** anywhere.
5. In the same window, type https://rowingpals.com/coach/ in the address bar.
   - [ ] You are told you are not a coach and sent to `/go` (as in 0.4).
6. **Links to the coach app.** Open https://rowingpals.com, then **/privacy**, **/terms** and **/support**.
   - [ ] None of them has a link to the coach pages.
7. **Question for you: should rowingpals.com/coach be hidden from Google? Answer yes or no.** Yes adds a noindex tag and a
   `robots.txt` line; no leaves it as it is (it is not linked from anywhere but `/go`). The spec has no noindex, so today it is **no**.

## 6. A whole week with no iPhone

This is the whole thing end to end, the way a coach with no iPhone would use it. Use a **laptop** (Chrome or Safari, a window 1,440 px
wide) for the steps, and the **iPad** where it says so. Use **new** staging data where you can: a new account, a new club called
**Web Test Club** (so you do not disturb your real club). A second browser window, signed in as a rower on `/go`, plays the rowers;
if you have only one browser, use a private window.

### 6.1 Make the club and become its coach (laptop)
1. Open https://rowingpals.com/coach/ in a **private window**, click **Create account** and make a new account with an email you can reach
   (a plus address works). Enter the code from the email, then finish the steps (username, date of birth).
2. On the club screen click **Create a club**. Name it **Web Test Club**, fill in the other fields, tick **I coach this club** and click **Create**.
   - [ ] You land on **Needs you** with a club name on the side bar and nothing alarming (an empty club says what to do first).

### 6.2 Invite rowers (laptop)
1. Click **Club** in the side bar, then **Members**, then **Invite a rower**. Search for two rower accounts you own (or the second
   account you made) and click **Invite** beside each. Click **Done**.
   - [ ] **Invited · 2** lists them as **Hasn’t answered yet**.
2. Copy the **Invite code**.
3. In the second window, sign in as one rower on `/go/`, join **Web Test Club** with the code (or accept the invitation), and finish setup.
   Repeat with the other invited rower if you can.
   - [ ] Back in the coach window, reload **Club**: **Members · N** now lists them.

### 6.3 Squads (laptop)
1. Click **Rowers** in the side bar, click **Squads** (top right), then **New squad**. Name it **Novice women**, tick a rower, click **Save**.
2. Make a second squad, **Senior men**, with the other rower.
   - [ ] Both squads list their members, and **Rowers** shows each rower's squad.

### 6.4 Practices (laptop, then iPad)
1. Click **Calendar**, pick tomorrow in the month, click **Add**, then **Practice**.
2. Give it a title (**Tuesday erg**), a time, and under **Squads** pick **Whole club**. Turn **Every week** on and set **Until** about four weeks on. Click **Save**.
   - [ ] The practice appears on that day and, 4 times, on the same weekday after it. The footer says how many rowers were told.
3. **Add** again: **Weights session** (an exercise or two) and **Mixed session** (an erg piece and an exercise) on other days.
4. Add a **Race or regatta** for next Saturday.
5. On the **iPad**: open https://rowingpals.com/coach/ , sign in, click **Calendar** and check the month and the week list fit without
   side-scrolling, and open a practice.
   - [ ] Everything is tappable and the editor opens beside the month.

### 6.5 The rowers answer, and the coach sees it (two windows)
1. In the rower's window (`/go/`), open **Your week** and click **Available** on tomorrow's practice; click **Can’t** on another and give a reason.
   For the race, under **Can you race?** click **Yes**.
2. In the coach window click **Calendar**, open **Who's available** for the practice.
   - [ ] The rower's answers show, by group, with the reason for **Can't**. **Needs you** shows the same people under its lines.

### 6.6 Register (laptop; iPad sideways if you have one)
1. Open a practice for today (or edit one to today), click **Take register**, mark one rower **Present** and another **Absent** (the buttons are **Present**, **Late**, **Absent**, **Excused**), click **Save register**.
   - [ ] **Attendance** (Calendar, **Attendance**) counts them. Leaving the register with unsaved marks asks first.

### 6.7 Workouts and results
1. Click **Workouts**, then **New land session**. Give it a title, make **4×500m** with a rest, set **For** to a squad, a date of today, and click **Set**.
   - [ ] The workout card appears, and **N rowers get “New workout from your coach”** was shown before you set it.
2. On today's workout card click **Open notepad** (the same button is on the workout's results page). Type a split for each rower on each
   piece (section 4.4 shows how: click a box, type, **Return**).
   - [ ] The workout's results page shows the splits and targets, and **Share workout** makes a picture (compare it with the iPhone's if you have one).

### 6.8 Boats (laptop, then the iPad)
1. **Boats**, **New water session**. Pick the practice, set the time, and click **Save**.
2. Click **Add a boat**, then **New boat**, pick **Eight**, give it a name, click each seat and pick a rower (tap-then-tap on the iPad), and click **Save boat**.
   - [ ] The boat shows at the right size, every seat has a name, and **Save boat** is not greyed.
3. Click **Send to N rowers**.
   - [ ] The rowers get the alert (second window, on `/go` the week shows their seat).

### 6.9 Compare and progress
1. **Compare**. Under **Compare chart**, pick **2k speed** for **Across** and **Getting faster** for **Up**, and tick a few rowers in the table.
   - [ ] The chart draws, dots coloured by group, with the table beneath. A rower with no showable prediction shows a blank or **No erg posts**, never **NaN**, **0:00** or a made-up Improved.
2. Click **Add a test score** on a rower's page and enter a 2k time.
   - [ ] **Needs you** drops the "No erg posts" line for that rower.

### 6.10 Announcements, challenges and erg events
1. **Announcements**, **New announcement**. Write a heading and a message, click **Post**.
   - [ ] It appears at the top of the Announcements list and on the Calendar. (Rowers see it in the iPhone app only: `/go` has no announcements.)
2. **Club**, **New challenge**. Set a **Club total** of 42,000m for next month, save.
   - [ ] It shows under **Challenges** in **On now**.
3. **Club**, **New erg event**. Make a 2k event for the weekend, save.
   - [ ] It shows on the Calendar and on the Club page.

### 6.11 Notepad and notebook
1. On the workout from 6.7, click **Open notepad** and type a note in the notepad. Click **Notebook** in the side bar (the side bar's **Notepad** opens the Notebook).
   - [ ] The workout's notepad is listed in the Notebook, and its note is still there after a reload. A failed save says so and keeps your typing.

### 6.12 Profile and logging out
1. Click your name at the bottom of the side bar. Change your name and your photo, then save.
2. Click **Log out**.
   - [ ] You land on the sign-in page and Back does not return you to the coach pages.
3. Sign in again.
   - [ ] You land on **Needs you** and everything you made is there.

### 6.13 If anything differed
Send a screenshot with the step number, the window width, and whether it was the laptop or the iPad.
