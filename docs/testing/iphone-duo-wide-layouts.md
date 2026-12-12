# iPhone Duo wide layouts: phone checklist (decision 118, 2026-12-12)

Branch `t50-iphone-duo-wide`. No migration: nothing on staging changes. You need the iPhone Duo (or, if you only have a
normal iPhone, do section 2 alone: that checks the phone layout is unchanged). Use your own staging account (**A**),
which rows and coaches. Sections 8 and 9 need a second rower (**B**) in the same club, and section 9 needs at least
two water sessions on the same day with two boats each (make them in the coach Calendar first; they can be deleted
afterwards).

**The three ways to hold the Duo**, used in every section:
- **Closed**: folded shut, using the small outer screen. The app must look exactly as it does on any iPhone.
- **Half-open**: unfolded partway, like a small laptop (about 130°). The inner screen lights and the app goes wide.
- **Flat**: unfolded all the way. Same wide layout as half-open.

"Wide" means the window is at least 700 points across; on the Duo that is the inner screen, whether half-open or flat.

## 1. Before you start

1. On the Mac, open **Rowing Pals.xcodeproj** in Xcode.
2. At the top of the Xcode window, click the device menu (beside the **Rowing Pals** scheme) and pick your iPhone Duo.
3. Press **Run** (▶) and wait for the app to open on the Duo.
4. If the app opens in coaching and you want to row (or the other way round), you switch with: rowing → **Profile** →
   the gear (top right) → **Switch to coaching**; coaching → the round photo of yourself (top right of Rowers) →
   **Switch to rowing**. This only changes which half of the app you see on this phone; nothing is saved online.

## 2. Folded, nothing has moved

Hold the Duo **closed** (or use any normal iPhone). Go through every tab once.

1. Rowing: tap **Feed**, **Rankings**, **Calendar**, **Profile** in turn.
   - [ ] Each looks exactly as it did before this build: one column, the same cards, the same sizes.
   - [ ] Profile still has the **Overview / PBs / Posts** switch (the wide **Bests / Posts / More** switch is only on
     the inner screen).
   - [ ] Rankings → **Test results** still shows the "Best in your group" cards.
2. Coaching: tap **Rowers**, **Workouts**, **Boats**, **Calendar** in turn.
   - [ ] Each looks as before.
3. Coaching → **Boats** → open a saved boat, or a session's boat.
   - [ ] Each seated rower shows their **2k** under their name (for example "6:37"). *Added: tell me if you don't want
     it.* A rower with no 2k shows nothing there.
   - [ ] You can **drag a rower** from one seat onto another seat, or from **Not seated** onto a seat. *Added: tell me
     if you don't want it.*
4. Open **Settings** (rowing: Profile → gear; coaching: your photo → Settings).
   - [ ] One column, as before.

## 3. The tab bar and the shell (inner screen)

Unfold the Duo **flat**.
1. Look at the bottom of the screen.
   - [ ] The tab bar floats in the middle, no wider than on a phone, with the **+** (Log) button beside it.
   - [ ] Scroll any long list down: the tab bar shrinks; scroll back up: it grows again. Content scrolls under it.
2. Swipe in from the left edge on any screen you pushed into (a post, a rower, Settings' inner pages).
   - [ ] It goes back, as on the phone.
3. Hold it **half-open**.
   - [ ] Same wide layout as flat.

## 4. Rowing: Feed (inner screen)

1. Tap **Feed**.
   - [ ] Three parts: the list of posts on the left, the photo in the middle, and the post's details (Session total,
     Split breakdown, comments) on the right. The first post is open.
2. Tap a different post in the list.
   - [ ] The middle and right change to that post.
3. Scroll the right-hand details.
   - [ ] Nothing in them sits under the clock and wifi signs at the top right of the screen. (Known on the simulator:
     the Session total and Split breakdown cards run under them. If you see it on the phone, tell me.)
4. Look at a card in the left-hand list.
   - [ ] The headings DISTANCE, TIME and /500M are on one line each (known on the simulator: "DISTAN/CE" breaks).
   - [ ] The comment button shows its number in full (known on the simulator: it is cut to "💬 (").
   - [ ] The post you are reading is marked in the list (known on the simulator: it is not).
5. Fold **closed**, then unfold **flat** again.
   - [ ] The same post is still open.
6. Scroll the list down a long way, then tap **Feed** again in the tab bar.
   - [ ] The list scrolls back to the top. The open post stays open.

## 5. Rowing: Rankings (inner screen)

1. Tap **Rankings**. The switch **Volume / Test results / Challenges** sits beside the title. *Added: tell me if you
   don't want it there.*
2. **Volume**.
   - [ ] The board has extra columns: **Level**, **Streak** and **Behind** (how far behind the rower above). *Added:
     tell me if you don't want them.*
   - [ ] The filter button shows its full label (known on the simulator: it is cut to "Senior men · My…").
3. **Test results**.
   - [ ] The tests (2k, 6k, 30 min…) are tiles on the left; the board for the chosen one is on the right.
   - [ ] On a test where you are on the board, the tile shows **"You #N"** (your place). *Added: tell me if you don't
     want it.*
   - [ ] The last tile is **"+ Add test"**. *Added: tell me if you don't want it.* Tap it: it opens Your bests, as on
     the phone. Press Back without saving.
   - [ ] The board has **Time, Split, Rate, Date** columns. *Added: tell me if you don't want them.* A best you typed
     in shows ENTERED and "—" for rate.
   - [ ] The "Best in your group" cards are not shown on the wide screen (they are on the phone). *Added: tell me if
     you want them back.*
   - [ ] Two rowers with the same time are always in the same order, however often you reopen it. *Added (a fix).*
   - [ ] The first time you open Test results after unfolding, it does not show every tile as "—" and "No results
     yet" for a second before the results arrive (seen once on the simulator).
4. **Challenges**.
   - [ ] The list fills the screen sensibly (on the simulator it is one wide column). Tell me if you want it in two
     columns.
5. Open the 2k board while **closed**, then unfold.
   - [ ] The wide screen opens on Test results with 2k chosen.

## 6. Rowing: Calendar (inner screen)

1. Tap **Calendar**.
   - [ ] This week / Next week on the left with the days listed; the chosen day's sessions on the right.
   - [ ] A week with nothing on shows a large empty right-hand side reading "Choose one from the list." Tell me if you
     want something else there.
2. Tap a session the coach has set.
   - [ ] Its details show on the right, with the **Going / Not going** answer. Change your answer, then change it
     back.
   - [ ] The answer changes at once on the right and in the list.

## 7. Rowing: Profile (inner screen)

1. Tap **Profile**.
   - [ ] Left column: your photo, name, followers, the four numbers (weekly volume, sessions, PBs, streak days) as tiles,
     and the This week chart. It does not scroll at normal text size.
   - [ ] Right column: a **Bests / Posts / More** switch. *The "More" choice is added: tell me if you don't want it.*
2. **Bests**.
   - [ ] Nine tests in two rows: **five across, then four** (500m, 1k, 2k, 5k, 6k; 10k, 4 min, 30 min, 60 min).
     *Added: tell me if you don't want it.*
   - [ ] Recent posts fill the space below.
3. **Posts**.
   - [ ] Your posts as a grid of photos, five across. Private posts show the crossed-out eye.
4. **More**.
   - [ ] The 2k and 5k predictions and the Consistency squares.
5. Scroll the right column down, then tap **Profile** in the tab bar again.
   - [ ] It scrolls back to the top.
6. In iPhone **Settings → Accessibility → Display & Text Size → Larger Text**, drag the slider to the largest size.
   Come back to Rowing Pals → Profile.
   - [ ] The left column now scrolls so nothing is cut off. Put the text size back afterwards.
7. Tap the gear (top right).
   - [ ] Settings opens. (On the simulator the gear once did nothing right after folding and unfolding, and worked
     the next time. If you can make it fail, tell me how.)
8. Open another rower's profile (Feed → tap their name, or Profile → **Find rowers**).
   - [ ] Their profile fills the screen: their details on the left, their bests and volume tiles four across on the
     right.

## 8. Settings and other forms (inner screen)

1. Open Settings.
   - [ ] **Two columns**: Switch, Appearance, Your club, Boats on the left; Notifications, Privacy and the rest on the
     right. *Added: tell me if you want one column.*
   - [ ] Every row's text shows in full (known on the simulator: in coaching Settings, "Volume rankings only;
     everything else is me…" is cut with "…").
2. Fold **closed** while Settings is open.
   - [ ] One column, at the same place.
3. Open Edit profile, Squads, Manage club and other one-column pages.
   - [ ] They sit in a centred column, not stretched across the whole screen.

## 9. Coaching: Rowers, Workouts, Calendar (inner screen)

1. **Rowers**.
   - [ ] Rower cards on the left; the chosen rower's page on the right. The chosen card has a blue edge.
   - [ ] Tap another rower: the right side changes.
   - [ ] Fold and unfold: the same rower is still chosen.
2. **Workouts**.
   - [ ] Workouts list on the left; the chosen workout's results and notepad on the right.
   - [ ] Open a workout's notebook with **many reps** (10 or more). The columns either fit or scroll sideways;
     nothing is cut off.
   - [ ] Fold and unfold: the same workout is still open.
3. **Calendar**.
   - [ ] A full month grid on the left, filling the height above the tab bar. Days with something on show small chips
     with the time and the name (for example "Water 06:00", "6 x 750m"). *Added: tell me if you don't want them.*
   - [ ] A day with more than fits shows **"+N"**.
   - [ ] A **cancelled practice** shows no chip. *Added: tell me if you'd rather see it struck through.*
   - [ ] Tap a day: it is circled, and its sessions show on the right.
   - [ ] Fold and unfold: the same day is still chosen.
   - [ ] The week-start note ("Weeks start on Monday: change it in Settings") is not on the wide screen. Tell me if you
     want it.

## 10. Coaching: Boats (inner screen)

The wide Boats screen lets you edit **every boat of a day at once** and save them with one Save.

1. Tap **Boats**.
   - [ ] Sessions and Saved boats on the left; the chosen session's boats on the right, each with its seats; **Not
     seated** on the far right.
   - [ ] Under each boat, the **crew average** 2k. *Added: tell me if you don't want it.*
   - [ ] Every other water session on the same day shows its boats too ("same-session boats"). *Added: tell me if you
     don't want it.*
2. **Drag between two boats.** Drag a rower from a seat in boat 1 onto a seat in boat 2.
   - [ ] They swap (or move, if the seat was empty). Both boats show **"Not saved"**.
3. **Drag to Not seated and back.**
   - [ ] The rower moves to Not seated, then back onto a seat.
4. **A saved boat refuses a move from a session boat.** Drag a rower from a session's boat onto a saved boat.
   - [ ] It is refused (nothing moves).
5. **Leave with changes.** With a boat marked Not saved, tap a different session in the list.
   - [ ] "Save changes?" appears with **Save**, **Discard** and **Cancel**. Tap **Cancel**: you stay. Try again and tap
     **Discard**: the changes go.
6. **Save.** Make a change and tap **Save** (top right).
   - [ ] The Not saved marks go. Rowers in the boat get their notification as before.
   - [ ] Turn on Airplane Mode, make a change, tap Save: the boat shows **Not sent** with **Try again** and **Undo**.
     Turn Airplane Mode off and tap Try again: it saves.
7. **Leave the tab with changes.** Make a change and tap **Calendar** in the tab bar.
   - [ ] "Save changes?" appears. Tap **Discard**.
8. **Fold with changes.** Make a change, then fold **closed**.
   - [ ] The list row of that boat shows **"Not saved"**. *Added: tell me if you don't want it.*
   - [ ] Open it: your change is still there.
   - [ ] Swipe in from the left edge: the change is still kept (the edge swipe keeps the draft). *Added.*
   - [ ] Tap Back: **"Save changes?"** appears. *Added: tell me if you don't want it.* Tap **Discard**.
9. **Delete a saved boat.** Open a saved boat on the wide screen and scroll to its foot.
   - [ ] **Delete** is a red row at the foot of the card (the plan had it beside Save; I moved it to match decision
     99). Tap it and then **Cancel** unless you want to delete it.
10. Open a 4− with a coxswain-style rower.
    - [ ] A rower whose usual position is cox shows a **"Cox"** chip on their seat, on both the wide and the folded
      screen.

## 11. Folding while working

1. On any screen, unfold from closed to flat.
   - [ ] The wide layout appears at once; you never see a squashed phone layout first.
2. Fold back.
   - [ ] The phone layout appears at once, on the same screen.
3. Do this on Feed (post open), Rowers (rower chosen), Workouts (notebook open), Calendar (day chosen) and Boats
   (unsaved change).
   - [ ] Every choice and every unsaved change survives both ways.

## 12. Things added beyond the design

Everything below was built beyond the plan or the canvas. Tell me any you don't want.
- [ ] The 2k under each name on a boat's seats (phone and wide).
- [ ] Drag a rower to a seat (phone and wide).
- [ ] Crew averages under each boat (wide).
- [ ] The other boats of the same day beside the chosen one (wide).
- [ ] Chips with time and name on the coach Calendar month (wide).
- [ ] Cancelled practices get no calendar chip.
- [ ] "You #N" on the Test results tiles (wide).
- [ ] Split, Rate and Date columns on test boards; Level, Streak and Behind on the Volume board (wide).
- [ ] The Rankings switch beside the title (wide).
- [ ] "Best in your group" cards left out (wide).
- [ ] Settings in two columns (wide).
- [ ] The Profile "More" choice, the "+ Add test" tile and the bests in rows of five and four (wide).
- [ ] Boats: Delete as a red row at the foot, not beside Save.
- [ ] Boats: "Save changes?" on Back from the folded boat page, and "Not saved" on list rows.
- [ ] Boats: the left-edge swipe keeps an unsaved boat.
- [ ] Rowers with the same time are always in the same order on the boards.
