# Rower Calendar month, weights and mixed sessions: phone test checklist

Decisions 114 and 115 in `docs/design/v2-decisions.md`. You need **two accounts**: a coach of your club
and a rower in it (your own **Piero** account works as either, signed in on two phones or one after the other).

## 1. The database change (staging) — do this first

Weights and mixed sessions can't be saved until this runs. Everything else works without it.

1. Go to **supabase.com**, sign in, and open the **staging** project (not production).
2. Click **SQL Editor** in the left bar, then **+ New query**.
3. In Finder, open `Rowing Pals/docs/migrations/2026-12-04-weights-mixed-sessions.sql`, select everything
   (**⌘A**), copy (**⌘C**), and paste it into the query box (**⌘V**).
4. Click **Run** (bottom right).
   - [ ] It finishes with "Success. No rows returned".
5. Running it again is safe.

## 2. Install the build

From Xcode: plug the iPhone in, choose it at the top of the Xcode window, and press **▶ Run**.

## 3. Make a weights session (coach)

1. Sign in as the **coach**. Tap the round **+** at the bottom right.
   - [ ] The list now has **Weights session** and **Mixed session** (dumbbell icons) after Water session.
2. Tap **Weights session**.
   - [ ] The screen is called **New weights session**; *What* already says **Weights**; there are no
     Water / Erg / Land training chips.
   - [ ] A **Plan** card says "No exercises yet", with **Add exercise** under it. **Save** is greyed out.
3. Tap **Add exercise**. Tap the **Back squat** chip. Set **Sets** to 4 and **Reps** to 6 with the − / +
   buttons. Under **Load** tap **% of max** and type **70**. Tap **Done**.
   - [ ] The Plan shows **Back squat** on the left and **4 × 6 · 70%** on the right.
4. Tap **Add exercise** again. Type **Plank** in *Name*, tap **Seconds**, set it to 45, tap **Bodyweight**,
   type a note "Keep the hips level", tap **Done**.
   - [ ] **Plank · 3 × 45 s · Bodyweight** appears under Back squat.
5. **Press and hold** Plank → **Move up**.
   - [ ] Plank is now first. (You can also drag a row onto another.)
6. Tap **Plank**, then **Remove exercise** at the bottom.
   - [ ] It's gone.
7. Set a day this week or next, a time, then **Save** (top right).
   - [ ] You're back on the Calendar; the session shows a **dumbbell** and **"1 exercise"**.

## 4. Make a mixed session (coach)

1. **Calendar** tab → tap a day → **Add** → **Mixed session**.
   - [ ] *What* says **Circuits**; the Plan has **Add exercise** and **Add erg piece**, and a **Rounds** row.
2. **Add erg piece** → **Time** → type **2000** (it shows **20:00**) → **Rate** 20 → **Done**.
   - [ ] **Erg** on the left, **20:00 · rate 20** on the right.
3. Add an exercise (any), set **Rounds** to 3, **Save**.
   - [ ] The Calendar row says **"3 rounds"**.
4. Try a rate of **60** on an erg piece.
   - [ ] "Invalid rate: enter a rate between 14 and 50." shows in red under the note and **Done** is greyed.

## 5. The rower's Calendar

1. Sign in as the **rower**. Open **Calendar**.
   - [ ] **Say which sessions you can make** says "… answered for this week and next".
   - [ ] A month card: the month name, ‹ ›, weekday letters, and **this week opened**: today has a blue
     ring and is filled, each day shows chips — the start time over an icon (dumbbell for the weights
     session) and a hollow ring for "not answered" — and **Rest** on empty days.
   - [ ] Other weeks show small dots under days with sessions (gold for a race).
2. Tap a day with a session in **another week**.
   - [ ] That week opens smoothly, the old one closes, **Today** appears top right, and the card under
     the month shows that day ("Tomorrow · …" or the date) with the session and **Available · Can't**.
3. Tap **Available**.
   - [ ] The chip's mark turns into a green tick and the banner count goes up.
4. Tap **›**, then **‹**, then **Today**.
   - [ ] The month changes; **Today** brings you back to this week with today selected.
5. Tap a faint day of next month (bottom right of the grid).
   - [ ] The month moves and that day's week opens.
6. Tap the weights session.
   - [ ] Its page shows a **Plan** card: **Back squat · 4 × 6 · 70%**. The mixed session shows
     **3 rounds of** with its items.
7. Settings → turn helper text off.
   - [ ] The key under the month and the "weeks start on Monday" line disappear.

## Built beyond the brief (check these too)

- Drag **and** long-press (Move up / Move down / Remove) to reorder plan items.
- A "No exercises yet" line in an empty Plan card.
- Club events that aren't races show as a chip with a calendar icon and "Event".
- Workouts set without a time show "Any time" on their chip.
