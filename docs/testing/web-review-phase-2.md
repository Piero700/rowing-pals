# Web review, Phase 2: test checklist

Decision 130 in `docs/design/v2-decisions.md`. Phase 2 comes in seven parts; each adds a section here when it is built.

| Section | What | Minutes |
| --- | --- | --- |
| 1 | The database update (run this before the other parts go live) | 10 |
| 2 | Alerts, asking for a crew, and a cox's boats | 25 |
| 3 | This week: the coach website's new home | 20 |
| 4 | The Add menu and its forms | 20 |
| 5 | One page per session | 25 |
| 6 | Crewing | 25 |
| 7 | Results, test times, and Sessions & results | 25 |
| 8 | Rowers, notes about a rower, and announcements to a squad | 20 |

## 1. The database update

Run this on **staging** only. Nothing on the website looks different yet. On the iPhone, boat sessions start asking rowers
if they can come.

### 1.1 Open the SQL editor

1. Open https://supabase.com/dashboard in your browser and sign in.
2. Click the **staging** project (reference `gdcgqesjzmbctyafdutn`).
3. In the left column click **SQL Editor**, then **New query** (top left).

### 1.2 See what it will convert

1. Paste this and click **Run**:

   ```sql
   select ws.starts_at, ws.title, ws.meet_at, c.name as club,
     (select coalesce(pr.title, 'Practice') from practices pr
      where pr.club_id = ws.club_id and not pr.cancelled and pr.kind = 'practice' and lower(btrim(coalesce(pr.title, ''))) <> 'erg'
        and ws.starts_at >= pr.starts_at - interval '30 minutes' and ws.starts_at < pr.ends_at
      order by abs(extract(epoch from pr.starts_at - ws.starts_at)) limit 1) as joins_practice
   from water_sessions ws join clubs c on c.id = ws.club_id
   where ws.event_id is null and ws.practice_id is null and ws.ends_at > now()
   order by ws.starts_at;
   ```

2. You see the boat sessions still to come that no practice asks about. Each one will start asking the rowers in its club if
   they can come. If `joins_practice` has a name, there is already a practice at that time and the boats go inside that one
   instead. Nobody gets an alert. "No rows" is fine: there is nothing to convert.
3. If you see one you don't want, such as boats left over from a race you deleted, delete it first: on the iPhone, open it
   in **Boats** and delete it. Then run the query again.

### 1.3 Run the update

1. Open the Terminal app, paste this and press **Return**. It copies the file.

   ```bash
   pbcopy < "/Users/piero/Documents/Rowing app/Rowing Pals/.claude/worktrees/wonderful-knuth-680278/docs/migrations/2026-12-15-web-phase-2.sql"
   ```

2. Back in Supabase click **New query**, click in the empty box and press **Cmd + V**.
3. Click **Run**. Supabase may warn that the query has destructive operations, because it replaces some rules and
   functions. Click **Run this query**.
4. **Expect:** a list of the outings it made, or "No rows". If you see a red error, nothing was changed: send me a
   screenshot. If it says to run the two 2026-12-14 files first, tell me and I'll give you the steps.

### 1.4 Check it ran

1. Click **New query**, paste this and click **Run**:

   ```sql
   select
     (select count(*) from information_schema.tables where table_schema = 'public' and table_name in
       ('practice_reminders', 'follow_up_done', 'session_notes', 'rower_notes', 'entered_test_history', 'announcement_squads')) as new_tables,
     (select count(*) from water_sessions where event_id is null and practice_id is null and ends_at > now()) as still_to_convert;
   ```

2. **Expect:** `new_tables` is **6** and `still_to_convert` is **0**.

### 1.5 Check it on the iPhone

You need a coach account and a rower account in the same club.

1. As the **coach**, open **Boats** and make a water session for tomorrow at a time with no practice.
   - [ ] As the **rower**, the Calendar shows it once, with **Available** and **Can't**. Ignore any alert about it here: section 2 turns that one off.
2. As the **coach**, move that water session an hour later.
   - [ ] As the **rower**, the time has changed, and there is an alert that it changed.
3. As the **rower**, tap **Available**. As the **coach**, delete the water session.
   - [ ] As the **rower**, it is cancelled, and there is an alert saying so.

## 2. Alerts, asking for a crew, and a cox's boats

Decision 131. Do all of section 1 first: this update builds on it. **Staging** only.

### 2.1 Run the second update

1. Copy the file: run this in Terminal.

   ```bash
   pbcopy < "/Users/piero/Documents/Rowing app/Rowing Pals/.claude/worktrees/wonderful-knuth-680278/docs/migrations/2026-12-15-attendance-and-crews.sql"
   ```

2. Open https://supabase.com/dashboard, click the **staging** project (`gdcgqesjzmbctyafdutn`), click **SQL Editor** on the
   left, then **New query**.
3. Click in the empty box, press **Cmd + V**, then click **Run**. If it warns about destructive operations, click
   **Run this query**.
4. **Expect:** a list of clubs, each with `availability_day` **5** (Friday). A red error means nothing changed: send me a
   screenshot.

### 2.2 Send the new alert wording to staging

Do this after 2.1. Without it the new alerts are made but no phone receives them.

1. Run this in Terminal:

   ```bash
   cd "/Users/piero/Documents/Rowing app/Rowing Pals/.claude/worktrees/wonderful-knuth-680278" && supabase functions deploy send-push --project-ref gdcgqesjzmbctyafdutn
   ```

2. **Expect:** it ends with "Deployed Functions" and `send-push`. If it asks you to log in, run `supabase login`, press
   Return, sign in in the browser, then run the command again.

### 2.3 New sessions are silent

You need a coach account and a rower account in the same club, each on its own phone or the coach on the website.

- [ ] As the **coach**, make a practice for tomorrow. The **rower** gets **no alert**, and it is in their Calendar.
- [ ] As the **coach**, set a workout for tomorrow. The **rower** gets **no alert**.
- [ ] As the **coach**, move the practice an hour later. The **rower** gets an alert that it changed.

### 2.4 Ask for a crew

1. As the **coach**, open **Calendar**, then **Who's available**. Tap tomorrow's session at the top of a group.
2. Scroll below **Plan boats for this session** and tap **Ask for a crew**.
   - [ ] **8+** is chosen, rowers who haven't answered are ticked, and the words they'll get are shown.
3. Tick the rower and tap **Ask 1 rower**.
   - [ ] The **rower** gets "We want to send out an 8 tomorrow at …. Are you available?"
   - [ ] Tapping it opens the session with that question above **Available** and **Can't**.
4. As the **rower**, tap **Available**. As the **coach**, leave Who's available and open it again.
   - [ ] It says **Asked for an 8 · 1 of 1 available**. Tapping it shows the name.
5. Open rowingpals.com/coach → **Calendar** → **Who's available** and pick the same session.
   - [ ] The same request and **Ask for a crew** are there.

### 2.5 The weekly question

- [ ] As the **coach** on the iPhone, Settings has **Ask rowers about next week · Every Friday**. Choose another day, then
      open rowingpals.com/coach → **Club** → **Season**: it shows the same day. Off works too.
- [ ] On the chosen day at 18:00, a **rower** with a session next week they haven't answered gets "Say which sessions you can
      make next week." Tapping it opens their Calendar. A rower who has answered everything gets nothing.

### 2.6 A cox

1. As the **rower**, open **Profile** → **Edit profile** and set the side to **Cox**.
2. As the **coach**, put the cox in one boat for a session this week and make a second boat in it. Publish both.
   - [ ] As the **cox**, the Calendar has **Boats this week**: the session, "You're coxing …", then "Also out: …".
   - [ ] Tapping it shows your boat, then the other boats.
   - [ ] A boat the coach hasn't published is not listed.
3. As the **cox**, open Settings → **Boats** and choose **Only my boat**.
   - [ ] Only your own boat is listed, and opening the session shows only that one.
4. Open rowingpals.com/go as the cox.
   - [ ] The day shows your boat and "Also out: …". **Account** has **Boats in your week** with the same two choices.

### 2.7 Keep or drop

Things I decided that you didn't ask for in words. Tell me any you want changed.

- [ ] The weekly question goes at **18:00** and starts on **Friday**. If next week has no sessions yet, it waits for one until
      **21:00** that evening, then gives up for the week.
- [ ] A workout with no time reminds at **08:00** on the day.
- [ ] Turning off **Practice reminders** also turns off the weekly question.
- [ ] The cox's choice is kept on each phone or browser, not on the account, and starts on **Every boat**.

## 3. This week: the coach website's new home

Nothing to run first. Open https://rowingpals.com/coach/ on a laptop and sign in as a coach whose club has sessions this week.
If the page looks like the old one, hold **Shift** and click the browser's reload button.

### 3.1 The side bar

- [ ] It reads **This week · Rowers · Boats · Sessions & results · Announcements · Club**, with your name at the foot.
- [ ] **Rowers** has **Attendance** and **Compare** at the top right.
- [ ] Type `rowingpals.com/coach/club-overview` in the address bar and press Return: it opens This week.

### 3.2 The week

Make the browser window as wide as your screen.

- [ ] There are seven columns, one per day, with today's name in blue.
- [ ] Each session's card has its time, kind, name and squads, a bar of who can come, and ✓ ✕ ? counts. The bar is amber when
      fewer than half can come.
- [ ] A coming outing says **No boats**, **1 of 2 boats published** or **Boats published**.
- [ ] A session that ended over two hours ago says **Register not taken** or **Register taken**.
1. Click a card.
   - [ ] The session opens on the right and the week becomes a list on the left. **Close** brings the columns back.
2. Click the **+** beside a day's name, then **Outing**.
   - [ ] The date is already that day. Click **‹ Week** to leave without saving.
3. Click **›**, then **Today**.
   - [ ] The heading says **Next week**, then **This week**.
4. Click **Squad: All** and pick a squad.
   - [ ] The cards, Needs doing and the squad's numbers are only that squad's, erg sessions and races too. Sessions for the whole club stay.
5. Click **Month**, then click a day.
   - [ ] That day's week opens.
6. Make the window about half as wide.
   - [ ] The week is a list, and clicking a session opens it as its own page with **‹ Week** at the top.

### 3.3 Needs doing

- [ ] It covers the week you are looking at and the one after it. Its number matches the one beside **This week** in the side bar.
1. Click a line such as "9 rowers haven't answered for next week".
   - [ ] It opens to their names.
2. Click **Remind all**.
   - [ ] WhatsApp opens with a message that names them and the right week. Don't send it.
3. Click the **✓** on any line.
   - [ ] It leaves the list, the number goes down, and it is under **Hide done** at the foot.
   - [ ] **Undo** brings it back.
4. If your club has two coaches, use **Assign to…** on a line.
   - [ ] It says who it is assigned to. Choosing **Unassign** clears it.
   - [ ] Signed in as the other coach, the line says **Assigned to you** and is at the top. A line you ticked is gone for them too.

5. Click **Take register** on a line, mark someone and save, then click **This week**.
   - [ ] The line has gone and the session's card says **Register taken**.

### 3.4 Squad · last 4 weeks

- [ ] It shows attendance, erg km and the 2k trend, with how many rowers the trend covers. Each one opens its page.
- [ ] **Attendance** opens on **4 weeks** and, if you picked a squad, on that squad.

### 3.5 Keep or drop

Things I decided that you didn't ask for in words. Tell me any you want changed.

- [ ] Ticked lines stay under **Show … done** so Undo is always there. A ticked line comes back by itself if its facts change,
      for example when someone answers one more session.
- [ ] With this week on screen, registers from the **last 7 days** are listed too, so Sunday's isn't lost on Monday.
- [ ] Rowers coming less, 2k not getting faster, and no erg posts are still in the list, one line for each.
- [ ] Events that ask who can come say **Asks who can come**, like races do.
- [ ] Announcements and races coming up are under **Month** only.
- [ ] **Attendance** has a new **Squad** menu, so the number you clicked is the one you land on.
- [ ] An erg session for the whole club stays when you pick a squad, even if it is at the same time as another squad's session.
- [ ] Lines about answers or boats that you assigned before this update may need assigning again, once.
- [ ] The page always opens on **Week**; it no longer remembers Month.

## 4. The Add menu and its forms

Nothing to run first. You need a coach signed in at https://rowingpals.com/coach/ and a rower in the same club. If the menu looks
like the old one, hold **Shift** and click the browser's reload button. Delete or cancel what you make when you finish.

### 4.1 The menu

1. On **This week**, click **+ Add** at the top right.
   - [ ] It has two groups. **Session**: Outing, Erg session, Gym session. **Event**: Race, Other event.
2. Click **Announcements** in the side bar, then **Club** and scroll to the challenges.
   - [ ] **+ New announcement**, **New challenge** and **New club test day** are there. They are no longer in the menu.

### 4.2 An outing

1. On **This week**, click the **+** beside tomorrow, then **Outing**.
2. Fill in **What**, **Place**, **Meet at** and **The plan**. Pick a squad. Turn on **Every week** and choose an **Until** date three
   weeks away. Click **Save**.
   - [ ] The week shows it, and it is open with its meeting place and plan. It says **No boats**.
   - [ ] The **rower** is asked if they can come, and gets no alert.
3. Click **Crew boats**.
   - [ ] The outing's boats page opens, with **Add boat**.
4. Go back to **This week**, click the outing, then **Edit**. Change only **Starts**, click **Save**, then **This and the rest of the series**.
   - [ ] Next week's outing has moved too.
5. Click **Edit** again, change **The plan** and click **Save**.
   - [ ] It says the rest of the series gets this plan in place of its own. Choose **This session only**.
   - [ ] Next week's outing still has the old plan.
6. Click **Edit** again, change only **What**, click **Save**, then **This and the rest of the series**.
   - [ ] Next week's outing has the new name and still has its own plan.

### 4.3 An erg session

1. Click the **+** beside a day to come, then **Erg session**. Add a piece.
   - [ ] **Ask rowers if they can come** is on, with **Lasts** 90 min, **Place** and **Remind rowers**.
2. Under **For**, click **Rowers**.
   - [ ] The switch goes, because only the club or a squad can be asked. Click **Whole club** to bring it back.
3. Click **Set**, then go to **This week**.
   - [ ] It is there once, with ✓ ✕ ? counts. The **rower** can answer it, and gets no alert.
4. As the **rower**, answer **Available**. As the **coach**, click the session, then **Edit**, and turn the switch off.
   - [ ] It says **Saving removes the 1 answer rowers have given. Nobody is told.** Click **Save**.
   - [ ] The erg session is still in the week, without counts.

### 4.4 A gym session

1. Click the **+** beside a day, then **Gym session**.
   - [ ] **Weights** and **Circuits** are at the top. **Circuits** adds **Add erg piece** and **Rounds**.
2. Choose **Circuits** and add an erg piece.
   - [ ] **Weights** can't be chosen until the erg piece is taken out.

### 4.5 Older sessions

- [ ] Open a plain session made before today, such as a land session, and click **Edit**. It opens as **Edit session**, as before.

### 4.6 Keep or drop

Things I decided that you didn't ask for in words. Tell me any you want changed.

- [ ] If a session already asks the same rowers at that time, a new erg session's switch starts **off**, so they aren't asked twice.
      You can turn it on.
- [ ] A new erg session starts at **06:30** instead of with no time, because asking needs one.
- [ ] **New outing** on the Boats page opens this same form.
- [ ] Saving a new outing opens it in the week, with a **Crew boats** button. That button is on every session with boats.
- [ ] The session beside the week also shows its meeting place, its plan and its erg session.
- [ ] Cancelling a session with boats says the boats go too.
- [ ] An older session whose boats have a different name keeps the old form, so the boats' name isn't overwritten.

## 5. One page per session

Nothing to run first. You need a coach signed in at https://rowingpals.com/coach/, a second coach for 5.5, and a rower in the same
club. If a session still opens the old pages, hold **Shift** and click the browser's reload button.

### 5.1 Opening it

1. On **This week**, click an outing still to come, then **Open** in the panel beside the week.
   - [ ] Its page shows the kind, name, day, time, squad and place, with **Edit** and **Cancel session** at the right.
   - [ ] The tabs are **Who's coming**, **Boats**, **Register** and **Notes**. It opens on **Who's coming**.
2. Click **‹ Week**, then open a session that has already started.
   - [ ] It opens on **Register**.
3. Open an erg session that asks rowers.
   - [ ] It has **Results** and no **Boats**. One that doesn't ask has only **Results** and **Notes**.
4. On a phone, or with the window narrow, click a session in the week.
   - [ ] Its page opens straight away.

### 5.2 Who's coming

1. Open an outing still to come. Next to a rower, click **Change**, choose **Can't**, type a reason and click **Save**.
   - [ ] The row shows ✕, the reason and **set by you**. The numbers at the side change.
   - [ ] The **rower** sees that answer in their app and can change it.
2. Click **Remind** next to someone who hasn't answered. WhatsApp opens; you don't have to send it.
   - [ ] The row says **reminded** with the day and time. It goes once they answer.
3. Open a session that has started and click **Who's coming**.
   - [ ] There is no **Change** and no **Remind**.

### 5.3 Boats

1. Open an outing still to come and click **Boats**.
   - [ ] Rowers who are available and in no boat are listed.
2. Click **Add boat**, crew it, save it, and go back to the outing's **Boats** tab. Click **Publish**.
   - [ ] You stay on the page and the boat says **Published**.
3. Click **Who's coming**.
   - [ ] **Boats so far** lists the boat, with how many are in it.
4. Open a race in the week.
   - [ ] Its boats are on the race's own page, under the answers.

### 5.4 Register and results

1. Open a session from today or earlier, click **Register**, mark two rowers and click **Save register**.
   - [ ] It says **Register saved ✓** and you stay on the page. **Save register** is always in view as you scroll.
2. Open a session on a later day and click **Register**.
   - [ ] It says which day the register opens.
3. Go to **Sessions & results** and click an erg session.
   - [ ] It opens that session's page on **Results**.

### 5.5 Notes

1. Open an outing, click **Notes** and type a line. Start a new line, type **@** and the first letters of a rower's name, and choose them. Finish
   the line and click **Save note**.
   - [ ] Before you save, it says whose notes the paragraph will be copied to. Afterwards it is under **Notes about rowers**.
   - [ ] The **rower** sees neither note anywhere.
2. Change that line in the session note and save again.
   - [ ] The note about the rower hasn't changed, and there is still only one.
3. Open the same outing's **Notes** as the **second coach** in another browser. As the **first coach**, change the note and save. As the **second
   coach**, type something else and click **Save note**.
   - [ ] Nothing is overwritten: the first coach's text is shown above yours, with **Put theirs above mine** and **Save mine instead**.
4. Type something and click another tab without saving.
   - [ ] It asks before you lose it.

### 5.6 Cancelling

1. Make a weekly outing. Open the first one and click **Cancel session**.
   - [ ] It offers **This session only** and **This and the rest of the series**, and says how many rowers are told.
2. Open an erg session you don't need and click **Delete**.
   - [ ] It says its scores and notes go with it.

### 5.7 Keep or drop

Things I decided that you didn't ask for in words. Tell me any you want changed.

- [ ] The Boats tab lists who is **Available, not in a boat yet**.
- [ ] Saving the register keeps you on the page. It used to go back to the week.
- [ ] On a narrow window a session opens its page straight away, without the panel.
- [ ] **Remind** sits beside each rower as well as **Remind the N** for everyone.
- [ ] **Sessions & results** is now a full-width list. It used to open the first erg session beside it.
- [ ] On a phone the four register marks share one line.
- [ ] An older plain session has no Boats tab until you choose **Plan boats for this session** on Who's available.
- [ ] Two rowers with the same name get their category after it in the **@** list, so a note can't go to the wrong one.

**Known limit:** an erg session's note is the same text as **Notes** on its iPhone notepad. The website checks for another coach's words before it saves
there. The iPhone app doesn't check: it saves the whole notepad. A coach typing in an iPhone notepad that was opened earlier can still write over a newer note. Outings' and gym
sessions' notes are not affected.

## 6. Crewing

You need a coach signed in at https://rowingpals.com/coach/ and an outing still to come that some rowers have answered, some haven't and one can't make.

### 6.1 Run the database update

It lets the website say **Changed since published**, and lets a saved crew's boat stay joined to that crew when you change it. Until you run it, a boat that
has changed says **Not published**, and saving it separates it from its saved crew; everything else here works.

1. Open the Terminal app, paste this and press **Return**. It copies the update; nothing is shown.

   ```bash
   pbcopy < "/Users/piero/Documents/Rowing app/Rowing Pals/.claude/worktrees/wonderful-knuth-680278/docs/migrations/2026-12-15-boat-changed.sql"
   ```

2. Open https://supabase.com/dashboard and click the **staging** project (reference `gdcgqesjzmbctyafdutn`).
3. In the left column click **SQL Editor**, then **New query** (top left).
4. Click in the empty box, press **Cmd + V**, then click **Run** (bottom right). If it warns about a destructive operation, click **Run this query**: the only
   thing it removes is its own older copy.
   - [ ] It says **Success. No rows returned**.

### 6.2 Crew an eight

1. On **This week** open the outing, click **Boats**, then **Add boat**.
   - [ ] You go straight to a boat on blue water, with **Bow** chosen. Its type suits how many are available.
2. Click **8+**.
   - [ ] There is a ring on every empty seat and a tag joined to each. The rows of seat buttons under the water are gone.
3. Click nine names in the list, one after the other.
   - [ ] Each goes in the chosen seat and the next empty seat is chosen for you.
4. Click **Save boat**, then **Publish**.
   - [ ] From **Add boat** to published took 14 clicks or fewer.
   - [ ] The button said how many, such as **Publish 1 crew to 9 rowers**, and the boat now says **Published**.

### 6.3 Who you can choose

1. Open a boat and click a seat.
   - [ ] The list has **Available**, **No answer**, **Can't** (closed) and **Already in a boat**, with how many are in each.
2. Click someone under **No answer**.
   - [ ] They are seated with a **?** on their seat.
3. Open **Can't**.
   - [ ] Each rower has their reason and can't be clicked.
4. Tick **Hide can't**, then change **Sort by** to **2k**, **Name** and **Side**.
   - [ ] **Can't** goes, and the order changes each time.
5. Hold a rower's seat on the boat for a moment, then drag it onto another seat.
   - [ ] The two swap.
6. Do 5 again on an iPad with a finger, then swipe along an eight on a narrow screen.
   - [ ] Holding drags; swiping scrolls the boat sideways.

### 6.4 Changed since published

1. Open a published boat, swap two rowers and click **Save boat**.
   - [ ] It says **Changed since published**, here and on **Boats** in the side bar.
2. Click **Publish**.
   - [ ] It says **Published** again.

### 6.5 Saved crews

1. Open a boat, type a name under **Boat name** and click **Save as crew**.
2. Click **Boats** in the side bar, then **Saved crews**.
   - [ ] The crew is there.
3. Open a different outing, then **Boats** and **Add boat**. Under **Saved crews**, click **Use** beside it.
   - [ ] Before you click, its line says if someone can't come or is in another boat.
   - [ ] The boat opens with the crew in it.

### 6.6 Boats in the side bar, and a race

1. Click **Boats**, then a boat.
   - [ ] It opens in its own outing. **‹ Boats** goes back to that outing's boats.
2. Open a race in the week and add a boat to it.
   - [ ] Crewing takes the whole page, and **‹ Boats** goes back to the race.
3. Change a crew, then click **‹ Boats** without saving.
   - [ ] It asks before you lose it.

### 6.7 Keep or drop

Things I decided that you didn't ask for in words. Tell me any you want changed.

- [ ] **Add boat** goes straight to a new boat. The window that asked "saved or new?" is gone; saved crews are beside the new boat instead.
- [ ] A boat saved with no name is called **Boat 1**, **Boat 2** and so on. Keeping it as a crew needs a name.
- [ ] **Save boat** never changes the saved crew the boat came from. **Update saved crew** does.
- [ ] "Saved boats" is now **Saved crews** on the website. The iPhone still says Saved boats.
- [ ] A name's tag can be clicked as well as the seat, and shows the rower's predicted 2k.
- [ ] A line under the boat says who is off their usual side.
- [ ] Opening a boat scrolls the page down to it, so the list of rowers is in view.
- [ ] **Boats** opens on the list of outings. It used to open today's first boat beside it.

## 7. Results, test times, and Sessions & results

There is nothing to run in Supabase for this one. You need a coach signed in at https://rowingpals.com/coach/ and an erg session from today or earlier with
at least three rowers. Use made-up rowers where you can: 7.3 puts times on the 2k board.

### 7.1 One table

1. Click **Sessions & results** in the side bar, then an erg session under **Past**.
   - [ ] It opens on **Results**: rowers down, pieces across, then **Average**, with **Squad average** at the bottom.
   - [ ] A number from a rower's own post has a filled dot. One a coach typed has a ring.
2. Click **vs target**, then **Splits**.
   - [ ] **vs target** shows **−** for faster than target and **+** for slower.
3. Click **Done**, then **Not done**, then **All**.
   - [ ] Only those rowers show each time.
4. Click **Erg order**, move a rower, then click **Done**.
   - [ ] The rows are in the new order, and still are after you reload the page.

### 7.2 Typing scores

1. Click an empty box in the table.
   - [ ] The typing bar opens at the bottom and stays there as you scroll.
2. Type a split and click **Next**.
   - [ ] It is saved, and the bar moves to the next rower who hasn't posted that piece.
3. Click **Sat out** for that rower.
   - [ ] Their box says **out**.
4. Click a number with a filled dot.
   - [ ] It says the post is used, and there is nothing to type in.
5. Click an empty box, type half a score, then click **This week**.
   - [ ] It asks before you lose it.

### 7.3 Counts as their 2k

1. Click **Sessions & results**, then **New erg session**. Tick **Test day**, choose **2k** under **Test**, choose today and at
   least three rowers, then click **Save**. Open its **Results**.
2. Click the first rower's box. Type their **Time** and click **Next**. Give one rower a time faster than their 2k PB, one a time slower than theirs, and for
   the third click **Split** and type only a split.
   - [ ] The first two have **Counts as their 2k** ticked. The third says **Needs a time**.
3. Open the **2k** board in the iPhone app.
   - [ ] Nothing has changed yet.
4. Back on the website, click **Save test times**.
   - [ ] It lists each rower and what changes, such as **was 6:31.0: new PB** and **was 6:35.0: current level, PB stays 6:35.0**.
5. Click **Save**.
   - [ ] Both rowers say **Saved**.
   - [ ] On the iPhone, the 2k board has both new times marked **ENTERED**, the slower one too.
6. On the website click **Rowers**, the rower with the slower time, **Tests**, then **2k**.
   - [ ] **Current personal best** is still their older, faster time.
   - [ ] **Every result** has the new time at the top as **Current level · Entered**.

### 7.4 Sessions & results

1. Click **Sessions & results**.
   - [ ] **Coming up** has the soonest first and **Past** the newest first. Gym sessions are there too.
   - [ ] Each has who it's for, how many are done, the squad's average, how far off target, and who noted it.
2. Click **Rower: All** and choose someone.
   - [ ] The numbers are now theirs, with how many erg sessions they've done, their average against target and their fastest piece.
3. Click the **×** on that choice.
   - [ ] Everyone is back.

### 7.5 Share results

1. Open an erg session three or more rowers have done and click **Share results**.
   - [ ] The picture has the squad's average for each piece and nobody's name.
2. Do the same for one that fewer than three have done.
   - [ ] The picture has the session and no averages.

### 7.6 Keep or drop

Things I decided that you didn't ask for in words. Tell me any you want changed.

- [ ] The website uses a rower's post over a number you typed. The iPhone's notepad still shows the typed one.
- [ ] A number typed before the rower posted is kept underneath, with **Clear the typed one** to remove it.
- [ ] **Next** skips rowers who have already posted that piece.
- [ ] The old Notepad's **Notes** box is now only on the session's **Notes** tab. Extra text and tables stay under the results.
- [ ] With more than four pieces the table also shows each rower's **Best** and **Fade**, as the Notepad did.
- [ ] The **Counts as their 2k** ticks aren't remembered. They are all on again when you come back, until a time is saved.
- [ ] The ticks don't show until the day of the test.
- [ ] Leaving a test day with times not yet on the board doesn't ask. The scores are kept, and **Save test times** is there when you come back.
- [ ] A coach who doesn't row isn't listed in the results, unless they posted, have a score or were chosen by name.
- [ ] If you change a time after saving it, the old one stays on the board, and the row says **Saved as …**, until you click **Save test times** again.
- [ ] A test time dated before one the rower already has goes into their history only.
- [ ] The shared picture leaves averages out with fewer than three rowers, as it would give away one person's split.
- [ ] PB history lists every result. It used to list only PBs.
- [ ] **Past** shows 50 sessions, then **Show more**.
- [ ] Deleting is on the session's own page. The bin and the **Open notepad** button in the list are gone.
- [ ] Old Notepad and Notebook links open the session's results or **Sessions & results**.

**Known limits:** in a 4, 30 or 60 minute test, a rower who covers exactly 500, 1,000, 2,000, 5,000, 6,000 or 10,000 m can't be saved, because the board would
take it for that distance's own test. The row says so.

## 8. Rowers, notes about a rower, and announcements to a squad

There is nothing to run in Supabase for this one. You need a coach signed in at https://rowingpals.com/coach/. For 8.4 your club needs at least one squad:
click **Club**, then **Squads** to make one.

### 8.1 The table

1. Click **Rowers** in the side bar.
   - [ ] One table: Rower, Side, 2k now with a ±, a small 8-week line, 2k trend, Attended, Erg km and Answered.
   - [ ] Every heading except Rower, Side and 2k now has its period under it, such as **4 wks**.
2. Scroll down the table.
   - [ ] The headings stay in view.
3. Click **This term**, then **Your dates** and choose two dates.
   - [ ] The numbers and the periods under the headings change.
4. Click **Category: All** and choose one, such as Senior men.
   - [ ] Only those rowers show.
5. Click a number under **2k trend**.
   - [ ] It opens to show which distances the change came from.
6. Click **Columns** and untick **Side**.
   - [ ] The column goes, and is still gone after you reload the page. Tick it again to bring it back.
7. Click **Export CSV** and open the file.
   - [ ] It has the same rowers, columns and numbers as the table. No coaches' notes are in it.

### 8.2 Comparing rowers

1. Tick two rowers with a predicted 2k.
   - [ ] The chart under the table has a line each, named at its end, with times up the side and dates along the foot. Faster is higher.
   - [ ] A 2k test posted with a photo shows as a diamond.
2. Tick more, until there are seven.
   - [ ] The names move to a list under the chart.
3. Click **Crew a boat with 7 ticked**, then go back.
   - [ ] Crewing opens with those rowers at the top of the list.

### 8.3 Notes about a rower

1. Click a rower's name, then **Notes**. Type a note and click **Save note**.
   - [ ] It shows at the top with your name and the time. Scores from their erg sessions are in the same list.
2. Type half a note, then click **This week**.
   - [ ] It asks before you lose it.
3. On the iPhone, sign in as that rower.
   - [ ] The note is nowhere in their app.
4. If you row as well, open your own name, then **Notes**.
   - [ ] It says only other coaches can read notes about you.
5. Click **Training**.
   - [ ] The weekly volume bars have a scale in km.

### 8.4 An announcement to a squad

1. Click **Announcements**, then **New announcement**. Beside **Who for** click **Squads** and choose one.
   - [ ] The line by **Post** counts that squad's rowers, such as **Notifies 8 rowers (Senior men) now**.
2. Type a heading and click **Post**. On two iPhones, open a rower in that squad and one who isn't.
   - [ ] Only the rower in the squad sees it.

### 8.5 Keep or drop

Things I decided that you didn't ask for in words. Tell me any you want changed.

- [ ] **Category** also has **Coxes**, and small tags (SM, NW) sit beside names. A phone hides the tags to save room.
- [ ] Your **Columns** choice is remembered on that computer only.
- [ ] With nobody ticked, the chart shows the rower you have open, or the first in the table with a line to draw.
- [ ] On a phone the chart's names go in a list under it, as there is no room at the ends.
- [ ] Pointing at the chart, or using the arrow keys on it, shows that week's times.
- [ ] A rower's own page shows attendance for the period chosen in the table. It used to be the term.
- [ ] A note written in a session has a link back to it.
- [ ] You can change who an announcement is for after posting it. The list says which squads it is for.
- [ ] Every coach in the club sees an announcement to a squad.
- [ ] Old Compare links open **Rowers**.
