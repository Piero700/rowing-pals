# Web review, Phase 3: your checklist

Decision 133. Tick each line as you go. You need a coach login and a rower login (two browsers, or one in a private window).

## 1. Before you start

- [ ] Run `docs/migrations/2026-12-15-web-phase-3.sql` on staging: open the Supabase staging project, **SQL Editor**, **New query**,
      paste the whole file, **Run**. It ends with **Phase 3 is set up.** It's safe to run twice.

## 2. A rower on the website (rowingpals.com/go)

- [ ] Click **Available** on a session. It turns blue in one click, and **Add a note** appears under it.
- [ ] Click **Add a note**, type "Only the first hour", **Save**. The note shows under the session, with **Edit note**.
- [ ] Click **Can't**, give a reason, **Save**. The note has gone. Click **Available** again: the reason has gone too.
- [ ] Under a session, "3 coming · 1 can't" shows the right numbers. Click it: the names of those coming show, and nobody who can't.
- [ ] As a coach, post an announcement. On /go it is at the top of the week. Click it to read it all. With two or more,
      **1 more** shows the rest.
- [ ] An announcement for one squad shows only to that squad's rowers.
- [ ] Add a race more than two weeks away that asks rowers. On /go it is under **Coming up**. Answer **Yes**, then add a note.
- [ ] On the phone, turn on aeroplane mode, change an answer, turn it off again: the answer is sent.
- [ ] Check in to a session that has a note with Available: the note is still there.

## 3. The iPhone

- [ ] Calendar, open a session, tap **Available**: a **Note (optional)** box shows. Type a note and tap **Save**.
- [ ] Tap **Can't**: the box is empty and named **Reason (optional)**.
- [ ] The same on a race.
- [ ] As a coach: the note shows under the rower's name in **Who's available**, in the register and on a race, and beside the name when
      you crew a boat.

## 4. A coach on the website

- [ ] The rower's note shows in the session's **Who's coming** and **Register**, the panel beside the week, **Who's available**, a
      race's **Can race** list, and the list of rowers when you crew a boat.

## 5. A coach plans a week on the website

Use a week you don't mind changing. These change real sessions on staging, and a move alerts its rowers.

- [ ] Go to next week on **This week**. With nothing on, **Copy last week** is in the middle; otherwise it is in **Add**.
- [ ] The box lists last week's sessions, ticked. One already in this week, or a test day, is unticked and says why. Untick
      one, then click **Copy**. The sessions appear at the same times, with no answers and no boats. No rower gets an alert.
- [ ] Open **Copy last week** again: what you copied says **Already in this week** and isn't ticked.
- [ ] Drag a session to another day. A box asks first and says how many rowers have answered. **Cancel** leaves it where it was.
- [ ] Drag it again and click **Move**. It is on its new day at the same time, its answers are gone, and its rowers get one alert.
- [ ] Press **Escape** while dragging: it goes back. A day that has passed doesn't light up.
- [ ] On an iPad, hold a session for half a second, then drag it. A quick swipe scrolls the page.
- [ ] Open a session and click **Move to…**. Choose a day and move it. It does the same without dragging.
- [ ] Move one session of a weekly series: choose **This one only**, then try another with **This and the rest**.
- [ ] Edit a session that isn't in a series, turn on **Every week**, choose **Until** and **Save**. The weeks after it have the
      same plan, with no boats or answers.
- [ ] A session that has started has no **Move to…** and doesn't drag. An erg session can move, but has no **Every week**.

## Added beyond the brief

- If the internet drops while a week is being copied, the list is read again, so nothing is copied twice by mistake.
- If a session moves to another day while a rower has the page open, their answer isn't saved for the wrong day: the page says so.
- Editing a session's date shows that rowers will be asked again.
- A rower's note also shows in **Who's available**.

- On the iPhone, a reason for Can't on a race now shows under the name in full, where it was cut short at the side.
- A moved session's two-hour reminder goes out again for its new day.
