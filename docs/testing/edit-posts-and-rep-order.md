# Edit posts, photo order, rep splits, photos on the post: phone checklist (decision 119, 2026-12-11)

Branch `t49-erg-photos-turns`. Use your own staging account. Every test post can be deleted afterwards (⋯ → Delete
post).

You need a few monitor photos taken with the iPhone's own Camera app (not Rowing Pals), so they're in your library:
- **A.** An interval workout that needs **two** photos to show every rep, e.g. 10 × 500m on a PM5: photo 1 showing
  reps 1–5 (and the summary), then scroll the monitor and take photo 2 showing reps 6–10.
- **B.** The same kind of workout where you take only the **first** photo (some reps missing).
- **C.** Any single continuous piece (a 2k or a 20 minutes), one photo.

## 1. Before you install

### Run `docs/migrations/2026-12-11-edit-posts.sql` on staging
Without it, Save post fails with an error saying `edit_session` can't be found. Nothing else needs it.
1. Open **supabase.com/dashboard** and sign in.
2. Click the **staging** project (Rowing-Pals-Dev), not production.
3. In the left bar click **SQL Editor**, then **+ New query**.
4. In Finder open `Rowing Pals/docs/migrations/2026-12-11-edit-posts.sql` in TextEdit. Press **⌘A**, then **⌘C**.
5. Click in the query box, press **⌘A**, then **⌘V**.
6. Click **Run** (bottom right).
   - [ ] "Success. No rows returned". Running it again is safe. If an error appears, screenshot it and send it to me;
     nothing will have changed (it's all one transaction).

If you haven't yet, run `docs/migrations/2026-12-11-entered-bests.sql` the same way (from the previous checklist).

Then, because this work is on the `t49-erg-photos-turns` branch: in Xcode choose **Integrate → Switch Branch…** and
pick `t49-erg-photos-turns`, then pick the iPhone and press **Run** (▶).

## 2. Photos put themselves in order

1. Tap **Log**, then the library button, and choose photos A, **photo 2 first, then photo 1** (tap them in that order).
   - [ ] Review shows **one** piece (the two screens joined), not two.
   - [ ] Its total is the whole workout (5000 m for 10 × 500m).
2. Under the piece, look for **Rep splits** with a number and **Show and edit** and a chevron.
   - [ ] It's collapsed at first, and the chevron makes clear it opens.
3. Tap it.
   - [ ] The table opens: reps **1 to 10 in order** (rep 1 first, even though its photo was chosen second).
   - [ ] Each rep's time, metres and rate match the monitor.
4. Tap it again.
   - [ ] It closes ("Hide" becomes "Show and edit").

## 3. Correcting a rep on Review

1. Open **Rep splits** again. Tap rep 3's time and change it by a second (e.g. 1:45.0 → 1:44.0). Tap elsewhere.
   - [ ] Rep 3's split changes with it.
   - [ ] The piece's total time above changes by the same second.
2. Change rep 3's rate. Tap elsewhere.
   - [ ] The piece's rate is the average of the reps' rates.
3. Post the session.
   - [ ] On the feed the card shows a small grey **EDITED** tag under the numbers, and **no rep table**.
4. Tap the post.
   - [ ] **SESSION TOTAL** has the grey **EDITED** tag beside it.
   - [ ] The rep table is on the post, with your corrected rep 3.

## 4. Missing reps: no table, it asks for another photo

1. **Log** → library → photo **B** only.
   - [ ] No **Rep splits** row. Instead: "5 of 10 reps are on your photos" (your numbers), a note saying the post shows
     the summary only without the rest, and an **Add photo** button.
2. Tap **Add photo** → **Choose from library** → the photo with the remaining reps.
   - [ ] The note goes and **Rep splits · 10** appears, in order.
3. Start again with photo B only and post it without adding the second photo.
   - [ ] Feed card: summary numbers only, no table.
   - [ ] The post: summary only, **no rep table and no "5 of 10" note**.

## 5. Every photo kept on the post, and zoom

1. Open the post from step 2 (two joined screens).
   - [ ] Under the main photo, **MORE PHOTOS** shows the second screen, captioned like "MAIN · 2 OF 2".
2. Tap the big photo at the top.
   - [ ] It opens full screen. Pinch to zoom in and out; drag around when zoomed.
   - [ ] Swipe sideways: the other screen photo is there, then any extra photos, then the selfie (if you took one).
3. Close it, then tap a photo in **MORE PHOTOS**.
   - [ ] It opens on that photo.
4. Tap a piece's small thumbnail in the splits breakdown (on a post with more than one piece).
   - [ ] It opens on that piece's photo.

## 6. Edit post

1. On one of your posts tap **⋯** (top right).
   - [ ] **Edit** is first in the bubble, then Make private, then Delete post.
2. Tap **Edit**.
   - [ ] "Loading your post…" briefly, then a screen like Review titled **Edit post**, with everything as you posted
     it: pieces and their photos, rep splits, extra photos, caption, zone, effort, session type, Trained with,
     leaderboards switch, who can see it.
   - [ ] There is no **Rowed in turns** section.
   - [ ] The button at the bottom says **Save post**.
3. Without changing anything, tap the back arrow.
   - [ ] It closes straight away, with **no** pop-up.
4. Open **Edit** again, change the caption, then tap back.
   - [ ] A pop-up: **Save your changes?** with **Save post**, **Discard changes** and **Keep editing**.
   - [ ] **Keep editing** leaves you on the screen with your change.
   - [ ] **Discard changes** closes it; the post still has the old caption.
5. Open **Edit** again, change the caption, then swipe from the left edge as if going back.
   - [ ] The screen springs back and the same pop-up appears (the swipe never just throws your changes away).
6. Choose **Save post** in the pop-up.
   - [ ] It closes and the post shows the new caption.
7. **Edit** again: open **Rep splits**, correct a rep, tap **Save post**.
   - [ ] The post's numbers and rep table show the correction, and the **EDITED** tag.
   - [ ] If the piece was a test distance (a 2k, a 5k), its leaderboard row shows the new time with **EDITED**.
8. **Edit** again: add a photo (Add another photo → library) and remove an extra photo, then **Save post**.
   - [ ] The post shows the new photo and not the removed one.
9. **Edit** a post with photo C and change nothing but the zone, then save.
   - [ ] No **EDITED** tag (only numbers different from the photo make it EDITED).

## 7. Who rowed, and who's tagged (fixes, 2026-12-11)

Needs a workout of at least 2 pieces from photos, and two people you can row with (clubmates, or friends who follow
you back).
1. On Review switch on **Rowed in turns**, tap **Choose who rowed**, add one person.
   - [ ] Straight away, without closing the sheet, they have the red delete button and a drag handle.
   - [ ] Delete them: they go back under **Add a rower**.
2. Add two people. Drag the second one you added to the top.
   - [ ] The order stays as you dropped it (rows 1, 2, 3 renumber), and stays after tapping **Done**.
3. Back on Review, look at **Trained with**.
   - [ ] It names the people who rowed (not "Tag the people you trained with"), friends outside your club too.
4. Post it, open your post.
   - [ ] Under the caption: "with" and their names.

## Built beyond the brief (check you're happy with these)

- The grey **EDITED** tag style is shared with ENTERED (`GreyTag`); new tokens `Tokens.Tag`, `Tokens.Review`,
  `Size.postStripPhoto`.
- Helper notes on Review's rep table and the post's photo strip ("Tap a photo to open it and zoom in") hide with the
  other helper text.
- Captions under the post's photos ("MAIN · 2 OF 2").
- The wording **Show and edit / Hide**, **Save your changes?**, **You've changed this post since it was posted.**
- A post whose reps are incomplete no longer posts those reps at all, so a rep at a test distance in it is not
  ranked (before, partial reps were posted and could rank).
- The old "8 of 10 reps were on the photo" note on the post is removed (decision 117 amended).
- Editing keeps an erg event the post counted for even after the event closes, as long as the main piece's numbers
  are unchanged.
- Review's Trained with empty text now reads "Tag the people you trained with" (was "clubmates"), since rowing in
  turns can tag friends outside the club; turn rowers can't be unticked there while turns are on.
- Edit is only in the post's ⋯ menu, not in the press-and-hold bubble on your profile's photo grid.
