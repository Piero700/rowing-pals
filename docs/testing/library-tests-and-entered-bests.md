# Library photos as tests, entered bests, reps and date on the post: phone checklist (decision 117, 2026-12-11)

Branch `t49-erg-photos-turns`. Use your own staging account (**A**). For section 5 you also need a second account
(**B**) in the same club, with the same gender and level as A. Test sessions can be deleted afterwards.

## 1. Before you install

### Run `docs/migrations/2026-12-11-entered-bests.sql` on staging
The app works without it, but entered bests won't reach the leaderboards until it has run.
1. Open **supabase.com/dashboard** and sign in.
2. Click the **staging** project (Rowing-Pals-Dev), not production.
3. In the left bar click **SQL Editor**, then **+ New query**.
4. In Finder open `Rowing Pals/docs/migrations/2026-12-11-entered-bests.sql` in TextEdit. Press **⌘A**, then **⌘C**.
5. Click in the query box, press **⌘A**, then **⌘V**.
6. Click **Run** (bottom right).
   - [ ] "Success. No rows returned". Running it again is safe. If an error appears, screenshot it and send it to me;
     nothing will have changed.
7. Optional check, in a new query: `select distance_key, time_ms from entered_results;`
   - [ ] One row for each best already typed in that is exactly a standard test (a 2k, a 5k, a 30 minutes…).

Then in Xcode pick the iPhone and press **Run** (▶) to install this build.

## 2. A library photo of a test counts

1. Take a photo of a monitor showing a finished **2k** with the iPhone's own Camera app (not Rowing Pals).
2. In Rowing Pals tap **Log**, then the library button, and choose that photo.
   - [ ] Review shows the piece with 2000 m read.
   - [ ] **Session type** shows, and the 2k test banner appears.
   - [ ] **Include on leaderboards** shows, switched on.
   - [ ] The old "Manual sessions … never appear on leaderboards" note is gone.
3. Post it.
   - [ ] Rankings → Tests → 2k: your time is on the board, without an ENTERED tag.
   - [ ] If it is faster than your earlier 2k results, the post shows "Personal best".
4. Log → library → choose a monitor photo, then tap **Add another piece** and type a piece in.
   - [ ] Session type, the test banner and Include on leaderboards disappear, and the note now says typed-in
     sessions don't go on leaderboards. (A typed piece can't be checked, so the whole session is manual.)
   - [ ] Remove the typed piece: they come back.
5. Log → **Enter session manually**, type a 2000 m piece.
   - [ ] Still Training only, no leaderboard switch, as before.

## 3. Reps on the post, not the feed

1. Post a monitor photo of an interval workout, e.g. **10 × 500m** (5000 m), from the camera or the library.
   - [ ] The **feed card** shows no rep table and no "All n reps" link.
   - [ ] Tap the post: **Split breakdown** shows the rep table.
   - [ ] It shows **at most 10 reps**, never more, each 500m.
   - [ ] If the photo didn't show every rep there is no rep table at all, only the summary (decision 119 replaced the
     old "8 of 10 reps" note; see `docs/testing/edit-posts-and-rep-order.md`).
   - [ ] Each rep has its **rate**. If you wear a heart-rate strap, the rates are your stroke rates (around 18–32),
     not your heart rate.
2. Open your earlier 10 × 500m post that showed 15 splits.
   - [ ] It now shows 10 reps at most.

## 4. Date posted

1. Open any post.
   - [ ] Under the session total: "Posted" with the day, date and time, e.g. "Posted Thu 3 Dec 2026 at 18:42".
   - [ ] The feed card doesn't show it.

## 5. Entered bests on the leaderboards

1. On **A**: Settings → **Your bests**. Enter a 2k time slower than any 2k A has posted, then a **5k** A has never
   posted. Save.
   - [ ] The explanation now says a standard test goes on its leaderboard marked Entered, and never counts as a PB.
2. Rankings → Tests → **5k**.
   - [ ] A is on the board with the typed time and a grey **ENTERED** tag, and no PB tag.
3. Rankings → Tests → **2k**.
   - [ ] A shows their **photographed** time (faster), with no ENTERED tag.
4. Back in Your bests, change the 2k to a time **faster** than A's photographed one. Save.
   - [ ] The 2k board now shows the typed time with ENTERED, still one row for A.
   - [ ] A's profile PBs and PB history don't change: no new PB, no new point in the progression.
5. On **B**, open Rankings → Tests → 5k.
   - [ ] B sees A's entered 5k with the ENTERED tag.
6. On A, delete the 5k in Your bests and save.
   - [ ] A is gone from the 5k board (unless A has a photographed 5k).
7. Sign-up: make a new account and fill in **Your bests** on the set-up step.
   - [ ] The note under the bests says a standard test goes on its leaderboard, marked Entered.
   - [ ] After set-up, that test's board shows the new account with ENTERED.

## Added beyond what you asked (check these too)
- A typed-in piece beside a monitor photo makes the whole session manual, so a typed time can't ride on a photo.
- Library photos also count for **erg events** and the **metres leaderboards**, not only tests.
- Entered bests also count on the **Tests tab tiles**, the **club group bests** and the **club ranks** on profiles,
  so every place that ranks tests agrees with the leaderboard.
- When a workout's total says reps are missing, the post says how many were on the photo.
- The leaderboard shows no "PB" tag on an entered best.
