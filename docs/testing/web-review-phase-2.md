# Web review, Phase 2: test checklist

Decision 130 in `docs/design/v2-decisions.md`. Phase 2 comes in seven parts; each adds a section here when it is built.

| Section | What | Minutes |
| --- | --- | --- |
| 1 | The database update (run this before the other parts go live) | 10 |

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
   - [ ] As the **rower**, the Calendar shows it once, with **Available** and **Can't**, and there is one alert.
2. As the **coach**, move that water session an hour later.
   - [ ] As the **rower**, the time has changed, and there is an alert that it changed.
3. As the **rower**, tap **Available**. As the **coach**, delete the water session.
   - [ ] As the **rower**, it is cancelled, and there is an alert saying so.
