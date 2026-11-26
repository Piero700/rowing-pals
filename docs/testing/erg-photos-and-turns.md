# Erg photos and rowing in turns: phone checklist (decisions 111 and 112, 2026-11-26)

Branch `t49-erg-photos-turns`. Use two staging accounts you can sign in to on the phone (call them **A**, the one
who posts, and **B**, a clubmate of A who rows or someone A follows). You'll use a third account **S** for the
"stranger" checks (not in A's club, not followed by A). Test sessions can be deleted afterwards.

## 1. Before you install (do these in this order)

**The feed and post pages fail to load until step (a) has run**, because they now read the new `rep_rates`
column. Do (a) first, then install the build.

### (a) Run `docs/migrations/2026-11-26-erg-photos.sql` on staging
1. Open **supabase.com/dashboard** and sign in.
2. Click the **staging** project (not production).
3. In the left bar click **SQL Editor**, then **+ New query**.
4. In Finder open `Rowing Pals/docs/migrations/2026-11-26-erg-photos.sql` in TextEdit. Press **⌘A**, then **⌘C**.
5. Click in the query box, press **⌘A**, then **⌘V**.
6. Click **Run** (bottom right).
   - [ ] "Success. No rows returned". Running it again is safe.
7. Optional check, in a new query:
   `select column_name from information_schema.columns where table_name='segments' and column_name in ('screen_photo_paths','rep_rates');`
   - [ ] It returns both names.

### (b) Run `docs/migrations/2026-11-26-rowing-in-turns.sql` on staging
1. In the SQL Editor click **+ New query**.
2. Open `Rowing Pals/docs/migrations/2026-11-26-rowing-in-turns.sql` in TextEdit, **⌘A**, **⌘C**.
3. Paste it into the query box (**⌘A**, **⌘V**) and click **Run**.
   - [ ] "Success. No rows returned". The file runs as one transaction and is safe to run again. If an error
     appears, screenshot it and send it to me; nothing will have changed.

This file includes the Check your splits function, so run the latest copy.

### (c) Deploy `delete-account` and `send-push` to staging
**Never deploy to production for this.** The deploy command doesn't ask which project; it uses whichever project
the folder is linked to, so check first.
1. Open **Terminal**.
2. Type `cd "/Users/piero/Documents/Rowing app/Rowing Pals"` and press Return.
3. Type `supabase --version` and press Return.
   - [ ] A version number appears. If "command not found", tell me and stop.
4. Type `supabase projects list` and press Return. If it says you're not logged in, type `supabase login`, press
   Return, finish signing in in the browser that opens, then run `supabase projects list` again.
   - [ ] In the table, the row with the **●** (the linked project) is the **STAGING** project.
5. If the ● is on the wrong project, or no row has it, link staging:
   1. In your browser open the staging project in the Supabase dashboard.
   2. Look at the address bar: it ends `.../project/` followed by 20 letters. Copy those 20 letters.
   3. In Terminal type `supabase link --project-ref ` and paste the 20 letters after it (no angle brackets), then
      press Return. It may ask for the database password; it's in the staging project under **Project Settings → Database**
      (you can reset it there if you don't have it).
   4. Run `supabase projects list` again and confirm the ● is on staging.
6. Type `supabase functions deploy delete-account` and press Return.
   - [ ] It ends with "Deployed Functions … delete-account".
7. Type `supabase functions deploy send-push` and press Return.
   - [ ] It ends with "Deployed Functions … send-push".

**Secrets:** `delete-account` only reads Supabase's own built-in values (URL, anon key, service role key), which are
always there. `send-push` also reads `APNS_KEY_ID`, `APNS_TEAM_ID` and `APNS_PRIVATE_KEY`. Deploying doesn't change
secrets, so if the earlier deploy of `send-push` to staging had them set they're still set. If they aren't, the
function answers "APNs secrets are not set" and no push is sent (the in-app alert still appears).

**Dashboard route instead of the CLI** (for each of the two functions):
1. In the staging project, click **Edge Functions** in the left bar.
2. Click the function's name (`delete-account` or `send-push`).
3. Click the **Code** tab.
4. In Finder open `Rowing Pals/supabase/functions/<name>/index.ts` in TextEdit (use `delete-account` or `send-push`
   for `<name>`), press **⌘A**, **⌘C**.
5. Click in the dashboard's code editor, press **⌘A**, then **⌘V** to replace everything.
6. Click **Deploy updates** (bottom right) and wait for the confirmation.

### (d) Install the build
From Xcode: plug the iPhone in, choose it at the top of the Xcode window, press **▶ Run**.

## 2. Several photos from Log

1. Tap **+** (Log). Choose to pick from your library, and select **3 or more** monitor photos at once (up to 10).
   - [ ] You can tick several photos in one go, and they all reach Review.
2. On Review, with photos from **one workout** (e.g. screens 1 and 2 of the same 6x500m):
   - [ ] They become **one piece**, not two, whether it was intervals or a continuous piece.
   - [ ] The piece's photos appear in a **sideways strip** with "N photos". Scroll it.
3. Tap a photo in the strip.
   - [ ] A full-screen viewer opens, black ground, X top right, "2 of 3" caption.
   - [ ] Swipe sideways between photos.
   - [ ] Pinch to zoom in; pan around while zoomed; paging is locked while zoomed.
   - [ ] Double-tap toggles between 1x and 2x.
   - [ ] **Edge swipe while zoomed:** with the photo zoomed in, put a finger at the very left edge and drag right. Check
     which wins (closing the viewer or panning the photo) and tell me; this was never tried on a real phone.
   - [ ] X closes it; an edge swipe from the left, when not zoomed, closes it.
4. **Thumbnail taps while scrolling:** flick the strip, then tap a thumbnail straight after.
   - [ ] The tap opens that photo (not a different one) and a flick doesn't open the viewer by mistake.
5. Same for the gallery thumbnails under the piece list (extra photos not read as monitor screens).
   - [ ] Tap opens the viewer on that photo, with all gallery photos swipeable.
   - [ ] Press and hold still gives the old menu.
6. Take two photos of **different** workouts.
   - [ ] They stay as separate pieces.
   - [ ] On the second piece, **Same workout as the piece above** joins it into the first. Both photos stay in the strip.
7. Move a piece's photo to the gallery (menu: **Not a monitor photo**) when the gallery is nearly full (10 photos).
   - [ ] The action isn't offered when the photos wouldn't fit.
8. Post it.
   - [ ] Every photo of the piece survives: open the post and the Review again from the feed and check none vanished.

## 3. Interval reps as a table

1. Post (or look at) an interval session such as 6x500m.
   - [ ] The feed card shows a table under the workout: **# / Time / Metres / /500m / Rate**, numbers lined up.
   - [ ] The fastest rep's split is in the **purple records colour**.
   - [ ] A rep with no rate shows "–".
2. Post a session with **more than 8** reps (12x250m).
   - [ ] The feed card shows 8 rows and a link **All 12 reps**; tapping it opens the post.
3. Open the post.
   - [ ] The full rep table sits in Split breakdown (open it if collapsed) with every rep.
4. Light mode (Settings → Appearance), repeat a look.
   - [ ] Readable, lines visible.

## 4. Rowed in turns: Review

1. Log a session with **2 or more pieces** (several reps or several photos).
   - [ ] On Review, below "Trained with", a **Rowed in turns** switch appears.
   - [ ] It also appears for photos picked from your **library** (those posts don't rank).
   - [ ] An interval photo whose reps weren't read counts as **one piece** of its totals.
2. Log a session with only one piece.
   - [ ] The switch isn't there.
3. Switch it on.
   - [ ] An **Order** row shows names, you first. Tap it.
4. In the **sheet**:
   - [ ] **Add a rower** lists clubmates and people you follow; tap one to add.
   - [ ] **Drag to reorder** the rowers by the handle; the order changes.
   - [ ] **Swipe left on a rower to remove** them; you (the poster) can't be removed.
   - [ ] A short helper line is at the foot (in your first 7 days of helper text).
   - [ ] **Swipe back from the left edge** closes the sheet without losing drag-to-reorder.
5. Back on Review:
   - [ ] Pieces go round in the order you set (You, B, You, B …).
   - [ ] Each piece row has a menu **Move to…**; pick someone else for one piece and that piece changes owner.
   - [ ] Reorder the rowers again: the piece you moved by hand stays moved.
   - [ ] Remove a rower: their pieces go back round to the others.
6. With only you in the list, or a rower with no piece:
   - [ ] Posting is blocked with a plain message: "Give yourself at least one piece." or "Give a piece to someone you rowed with." (and "Pick at least one person you rowed with." if no one else is picked).
7. Label one piece **Warm-up** (or **Cool-down**) with the switch on.
   - [ ] Posting is blocked: "Rowed in turns can't include a warm-up or cool-down. Remove it, or label it Main or Extra."
8. Tag someone in **Trained with**, switch turns on (the tags become the rowers), then switch it off.
   - [ ] Your earlier tags are back.
9. Move a piece by hand, then remove or join a photo before it.
   - [ ] The moved piece keeps its rower; no other piece changes owner.
10. Switch it off.
   - [ ] Posting is the normal single post again.

## 5. Posting in turns (two accounts)

1. As A, switch **Rowed in turns** on, add B, make sure each has pieces, and post.
   - [ ] The post goes up with no error and takes you back to the feed.
2. On **A's** feed:
   - [ ] A's post shows only A's pieces and the monitor photo, and says "with B".
3. Sign in as **B**:
   - [ ] B's feed has its own post with B's pieces, the same monitor photo, tagged with A.
   - [ ] B's post is visible to Everyone and ranks on leaderboards if A's photo was live.
   - [ ] Only A's post carries the caption, effort (RPE) and any coach-workout link.
4. As a third account that follows B but not A:
   - [ ] B's post and its photo load.
5. Post a **ranked** one (live photo) and a manual one (no live photo).
   - [ ] The manual one counts for totals but isn't on leaderboards.

## 6. The notification and Check your splits

1. B gets an alert when A posts:
   - [ ] Push: title **Rowed in turns**, body "A posted your erg session. Check your splits."
   - [ ] The Notifications list shows the alert; **B's club mates aren't told** the same upload as club posts, and A is not told about B's post.
2. **Open from the notification:** tap the alert.
   - [ ] B's post opens with a banner at the top: **Posted for you by A · Check your splits**.
3. Open Check your splits from **four places** and check each opens the same screen:
   - [ ] From the banner.
   - [ ] From **⋯** on the post (top right) → **Check your splits**.
   - [ ] From the notification (its tap opens the post; then the banner).
   - [ ] From the **Feed** (B's post on the Feed, tap it, then the banner); it opens inside the post, and swiping back returns to the post.
4. In Check your splits:
   - [ ] Each rep has a card (**Rep 1**, **Rep 2** …) with Time, Metres, Split (read-only).
   - [ ] A continuous piece shows one card called **Piece**, with no Remove.
   - [ ] **Session total** shows Total and Split lines.
   - [ ] Swipe back from the left edge closes it.
5. Change a rep's time (e.g. 1:45 to 1:44.0) and tap **Save** (top right).
   - [ ] Save is greyed until something changes.
   - [ ] The screen closes and the post reloads with the new reps and totals.
   - [ ] The **Feed** and your **Profile** also show the new numbers without leaving the app.
6. Remove a rep (red **Remove rep**), then Save.
   - [ ] One fewer rep and the totals drop.
   - [ ] With one rep left, Remove isn't offered.
7. Clear a rep's metres.
   - [ ] "Every rep needs a time and metres." and Save is greyed.
8. Note B's metres on **Rankings** before and after (for a ranked, non-private post).
   - [ ] Rankings changes by the difference. Screenshot before and after.
9. Check A's own post:
   - [ ] No banner and no Check your splits on A's own post.

## 7. Deleting posts and accounts

1. As A, delete A's post of a turns session.
   - [ ] B's post stays, **with its photo**, and B's numbers are unchanged.
2. Then as B, delete B's post.
   - [ ] It goes; nothing in A's feed breaks.
3. With a throwaway pair: A posts for B; **B deletes the account** (Settings → Delete account).
   - [ ] A's post and A's photo still load and A's totals are unchanged.
   - [ ] In the staging dashboard, **Storage → monitors**: A's folder is intact.
4. A throwaway account that has posted photos deletes its account.
   - [ ] In **Storage → monitors** and **selfies** the account's whole folder, including next screens, is gone.
5. If A deletes the account, B's post stays and B can still delete it, but **Check your splits** no longer shows.

## 8. SQL checks

Send me a screenshot of the two test accounts' ids first, then I'll give you the SQL with the ids filled in.
To find them: in the staging dashboard click **Table Editor** → **profiles** and screenshot the `id` and
`display_name` of A, B, and a stranger S (neither A's clubmate nor followed by A). For the Check your splits
checks, also **Table Editor** → **sessions**, filter `turns_group` "is not null", and screenshot `id`, `user_id`,
`posted_by` and `turns_group` for one group.

What each check proves:
- **Posting for A and B:** two sessions share one group, both `posted_by` A, B gets a `turns_post` notification, and each is tagged with the other.
- **A stranger is refused:** a call that includes S raises "You can't post for …" and writes nothing.
- **Deleting A's post** doesn't hand back the photo B's post still uses; deleting B's afterwards does.
- **Checking splits as B** updates B's reps, totals, `was_edited` and leaderboard totals.
- **Checking splits as A on A's own post** is refused ("You can only check splits on a post made for you.").
- **Checking splits with no reps** is refused ("Keep at least one rep, or delete the post.").
- **Adding reps** (more than the post had) is refused.

## 9. Built beyond what you asked

Please check each is wanted:
- **Same workout as the piece above**: join two pieces by hand.
- **Fastest rep in the records colour** (purple) in the rep table.
- **8-row cap with "All N reps"** on the feed card.
- **"Posted for you by…" banner** on a post made for you.
- **Rowed in turns sheet:** an **Order** row, an **Add a rower** list and **swipe to remove**.
- **Sanity limits on numbers** (server side): no split faster than 0:50 per 500m, 100 km or less, a day or less, rates 0 to 99.9.
- **A guard on `posted_by` and `turns_group`**: only the posting function can set them, so nobody can fake "posted for you".
- **Delete account now clears your whole photo folder**, including next screens (it left them behind before).
- **Reps can be corrected or removed, but not added**, and Check your splits isn't allowed on a post you made yourself.
- **Push title "Rowed in turns"** (my wording; you only specified the body).
- **Feed and Profile reload after a correction.**
- **Helper-text lines** (hidden after 7 days): on Check your splits, and in the turns sheet.
- **A club's other rowers in the same upload aren't sent a "club post" alert** for each other's posts.

## 10. Questions for you

- "People you follow" lets nearly anyone post into a public rower's account, because follows of public rowers are accepted automatically. You chose clubmates plus people you follow. Want a mutual-follow or clubmates-only option instead?
- Should corrections be capped (e.g. metres can't rise, time can't drop by more than 5%), or limited to a window such as 7 days? Today any plausible value works.

## Not included

- A setting to stop other people posting for you.
- Several people on several ergs at the same time.
- Moving a piece to a different rower **after** posting; Check your splits only edits or removes your own reps.
- Editing splits on a post you made yourself.
