# Web review, Phase 2: test checklist

Decision 130 in `docs/design/v2-decisions.md`. Phase 2 comes in seven parts; each adds a section here when it is built.

| Section | What | Minutes |
| --- | --- | --- |
| 1 | The database update (run this before the other parts go live) | 10 |
| 2 | Alerts, asking for a crew, and a cox's boats | 25 |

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
