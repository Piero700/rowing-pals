# iPhone Duo wide layouts: phone checklist (decision 118, revised 2026-12-12)

Branch `t50-iphone-duo-wide`. **No migration:** nothing on staging changes, so there is nothing to run before testing.

What this build is: the phone's app, kept exactly how it is for a conventional phone, but side by side and bigger on the
Duo's wide screen, with the tab bar standing in the empty strip on the right-hand side. You asked for this on 2026-12-12
("move the navigation bar to the un-used space on the right-hand side", "revert all changes that I did not come up
with", "do it on the side when closed also") and chose "Keep side-by-side, drop extras".

You need the iPhone Duo. Section 2's last step also needs an ordinary iPhone (or the iPhone 17 Pro simulator). Use your
own staging account (**A**), which rows and coaches. A second rower account is not needed.

**The three ways to hold the Duo**, used throughout:
- **Closed**: folded shut, using the small outer screen. The layout is the phone's, but the tab bar now stands in the
  right-hand strip.
- **Half-open**: unfolded partway, like a small laptop (about 130 degrees). The inner screen lights and the app goes wide.
- **Flat**: unfolded all the way. The same wide layout as half-open.

"Wide" means the window is at least 700 points across; on the Duo that is the inner screen, half-open or flat.

Lines marked **Added, check you want it** are the only things beyond what you asked for. Everything else is yours or is
simply the phone's own behaviour.

## 1. Before you start

1. On the Mac, open **Rowing Pals.xcodeproj** in Xcode.
2. At the top of the Xcode window, click the device menu (beside the **Rowing Pals** scheme) and pick your iPhone Duo.
3. Press **Run** (the play button) and wait for the app to open on the Duo.
4. To switch between rowing and coaching: rowing, tap **Profile**, tap the gear (top right), tap **Switch to coaching**.
   Coaching, tap the round photo of yourself (top right of Rowers), tap **Switch to rowing**. This only changes which
   half of the app you see on this phone; nothing is saved online.

## 2. The tab bar on the right (both Duo screens)

**Closed** first.
1. Hold the Duo closed and open the app. Tap each tab in turn.
   - [ ] The tab bar stands upright in the empty strip on the right, under the clock and wifi signs: the tabs one above
     the other in one glass pill, the **+** (Log) circle below it.
   - [ ] It is in the middle of the strip from top to bottom, not touching the clock.
   - [ ] Nothing in any tab sits underneath it, and nothing is cut off by it.
   - [ ] The tab you are on has the lighter glass block behind it; when you tap another tab the block slides up or down.
2. Scroll any long list (Feed, for example) down.
   - [ ] The tab pill slides out to the right and disappears. The **+** circle stays, a little smaller.
3. Scroll back up.
   - [ ] The pill slides back in.
4. Scroll down a long way, then tap the tab you are already on.
   - [ ] The screen scrolls back to the top.
5. Tap **+**.
   - [ ] Log opens as before. Close it.

**Flat** next. Unfold the Duo flat.
6. Repeat steps 1 to 5.
   - [ ] The same upright bar, in the strip on the right of the big screen. It does not float at the bottom.
   - [ ] The lists and pages run right down to the bottom edge of the screen, with no empty band where the bar used to
     be, and stop before the bar on the right.
7. Hold it **half-open**.
   - [ ] The same as flat.
8. Reduce Transparency: in iPhone Settings, Accessibility, Display & Text Size, switch **Reduce Transparency** on. Come
   back to Rowing Pals.
   - [ ] The bar is a more solid block, not see-through. Switch it off again afterwards.

**First-run tour** (it only shows once; replay it from Settings, then **Help**, then the tour).
9. Start the tour with the Duo flat, then again closed.
   - [ ] The tour's card stands to the left of the bar, level with the tab it is talking about, never under the bar.
   - [ ] Tap **Next** through every card; each points at the right tab.

**An ordinary iPhone** (or the iPhone 17 Pro simulator).
10. Run the app and look at the bottom.
    - [ ] The bar floats at the bottom, as it always did, with the **+** beside it. There is no upright bar.

## 3. Folded, nothing else has moved

Hold the Duo **closed**. Go through every tab once.

1. Rowing: tap **Feed**, **Rankings**, **Calendar**, **Profile** in turn.
   - [ ] Each looks as it did before this build: one column, the same cards, the same sizes. Only the tab bar has moved.
   - [ ] Profile still has the **Overview / PBs / Posts** switch.
2. Coaching: tap **Rowers**, **Workouts**, **Boats**, **Calendar** in turn.
   - [ ] Each looks as before.
3. Coaching, **Boats**, open a saved boat or a session's boat.
   - [ ] Each seated rower shows their **2k** under their name (for example "6:37"). This is your idea. A rower with
     no 2k shows nothing there.
   - [ ] The Boat type and Colour rows at the top of the page scroll sideways but stop before the bar on the right.
4. Open **Settings**.
   - [ ] One column, as before.

## 4. Rowing: Feed (wide)

Unfold flat and tap **Feed**.
1. Look at the screen.
   - [ ] The list of posts on the left, and the first post open beside it (photo and details).
   - [ ] A post in the list is the phone's feed card, with nothing cut off: the headings DISTANCE, TIME and /500M each
     on one line, and the comment button showing its number in full.
   - [ ] The post you are reading has a blue edge in the list.
2. Tap a different post in the list.
   - [ ] The open post changes, and so does the blue edge.
3. Scroll the open post's details.
   - [ ] Nothing runs under the clock and wifi signs, and nothing runs under the bar on the right.
   - [ ] There are no black gaps beside the photo.
4. Fold closed, then unfold flat again.
   - [ ] The same post is still open.
5. Scroll the list down a long way, then tap **Feed** in the bar.
   - [ ] The list scrolls back to the top. The open post stays open.

## 5. Rowing: Rankings (wide)

Tap **Rankings**.
1. **Volume**.
   - [ ] The phone's board with the phone's columns, laid out at the wide width. There are no extra columns.
   - [ ] The filter button at the top shows its whole label, wrapping onto two lines if it is long (for example
     "Novice women · Following"). It is not cut with "…".
2. **Test results**.
   - [ ] The list of tests (with the "Best in your group" cards, as on the phone) on the left; the board for the chosen
     test on the right, with the phone's columns.
   - [ ] Tap a different test: the board changes.
   - [ ] The chosen test's tile has a blue edge. Because the "Best in your group" cards are stacked above, the chosen
     tile may start below them: scroll the left column down if you cannot see it (see Deviations).
3. **Challenges**.
   - [ ] The challenge cards are in **two columns**. *Added, check you want it* (it stops one card stretching the
     whole width; say if you want one column).
4. Open the 2k board while **closed**, then unfold flat.
   - [ ] The wide screen opens on Test results with 2k chosen.

## 6. Rowing: Calendar (wide)

Tap **Calendar**.
1. [ ] The phone's week list on the left; on the right, a practice once you tap one.
2. Tap a practice the coach has set.
   - [ ] Its details show on the right, with the **Going / Not going** answer. Change your answer, then change it back.
   - [ ] The answer changes on the right and in the list at once.
3. Fold closed, then unfold flat.
   - [ ] The same practice is still open.

## 7. Rowing: Profile (wide)

*These checks come from the Profile and Feed part of the plan, being finished as this is written. If a line here does not
match what you see, tell me which and I will fix the line or the app.*

Tap **Profile**.
1. [ ] Two columns showing the phone's own content in the phone's own order, with nothing added: your photo, name and
   stats on the left; your bests, posts and the overview sections (predictions, consistency) on the right.
2. [ ] There is no "More" button, and nothing is stretched hollow or cut off.
3. Scroll the right-hand column down, then tap **Profile** in the bar.
   - [ ] It scrolls back to the top.
4. Tap the gear (top right).
   - [ ] Settings opens (section 9).
5. Open another rower's profile (tap their name in Feed).
   - [ ] It uses the width in the same way, and swiping in from the left edge goes back.

## 8. Coaching: Rowers, Workouts, Calendar (wide)

1. **Rowers**.
   - [ ] Rower cards on the left; the chosen rower's page on the right. The chosen card has a blue edge.
   - [ ] Tap another rower: the right side changes.
   - [ ] Fold and unfold: the same rower is still chosen.
2. **Workouts**.
   - [ ] Workouts on the left; the chosen workout's results and notepad on the right.
   - [ ] Open a workout's notebook with many reps (10 or more): nothing is cut off, and wide tables scroll sideways.
   - [ ] Fold and unfold: the same workout is still open.
3. **Calendar**.
   - [ ] A big month grid on the left, filling the height of the screen. A day with something on shows the phone
     calendar's own marker (the dots and flags), larger. There are no named chips.
   - [ ] Today is filled in. Tap another day: it is circled.
   - [ ] On the right: **Today** and **Tomorrow** with their sessions and an **Add** button each, and a gap between each
     heading and its Add button. If you pick another day, that day shows (and the day after, as on the phone).
   - [ ] Below them: announcements, challenges, next week's availability, races coming up and the week-start note
     ("Weeks start on Monday...") (see Deviations: the days come first).
   - [ ] Fold and unfold: the same day is still chosen.

## 9. Settings and other forms (wide)

1. Open Settings.
   - [ ] **Two columns** (Switch, Appearance, Your club, Boats on the left; Notifications, Privacy and the rest on the
     right). *Added, check you want it* (say if you want one column).
   - [ ] Every row's text shows in full, wrapping onto a second line rather than ending in "...".
2. Fold **closed** while Settings is open.
   - [ ] One column, at the same place.
3. Open Edit profile, Squads, Manage club and other one-column pages.
   - [ ] They sit in a centred column, not stretched across the whole screen.
4. Swipe in from the left edge on any page you pushed into.
   - [ ] It goes back, as on the phone.

## 10. Coaching: Boats (wide)

1. Tap **Boats**.
   - [ ] The phone's boats list on the left (session boats and saved boats, with tiles as on the phone, no "Not saved"
     marks and no averages); on the right, the phone's boat page for the open boat, drawn bigger so the seats fill the
     pane. Today's first session boat is open, or the first saved boat if there is none.
   - [ ] The open boat's tile in the list has a blue edge.
2. Tap another boat in the list.
   - [ ] The page on the right changes.
3. **2k on seats.**
   - [ ] Each seated rower shows their 2k under their name and side (for example "6:37"). This is your idea.
4. **A four or a pair.**
   - [ ] The seats are spaced out to fill the pane.
5. **An eight (8+).** Open an 8+ boat (or, to see one without saving, change a boat's type to 8+ and do not tap Save).
   - [ ] The boat does not fit the pane across, so the boat strip **scrolls sideways**, as on the phone (see
     Deviations). Nothing is squashed or cut with "...".
   - [ ] The Boat type and Colour rows scroll sideways but stop before the bar on the right.
6. **Edit and save as on the phone.** Change a seat, then tap **Save** (top right of the page).
   - [ ] It saves exactly as the phone does. Delete is the red row at the foot, as on the phone. Tap it, then **Cancel**,
     unless you want to delete the boat.
7. **Fold and unfold with an unsaved change.** Change a seat on the open boat but do **not** save. Fold closed.
   - [ ] The boat's page is open on the small screen with your change still there. *Added, check you want it* (this
     hand-over is mine; it stops a fold losing your work).
8. Tap **Back** (top left), without saving.
   - [ ] Your change is **discarded**: open the boat again and the seat is as it was saved.
9. Unfold flat again.
   - [ ] The same boat is chosen, back on the right.

## 11. Folding while working

1. On any screen, unfold from closed to flat.
   - [ ] The wide layout appears at once; you never see a squashed phone layout first.
2. Fold back.
   - [ ] The phone layout appears at once, on the same screen, and the bar is still on the right.
3. Do this on Feed (post open), Rowers (rower chosen), Workouts (notebook open), Calendar (day chosen) and Boats
   (boat open).
   - [ ] Every choice survives both ways.

## 12. Added, check you want it

These are the only things beyond what you asked for. Tell me any you do not want.
- [ ] Challenges in two columns (wide).
- [ ] Settings in two columns (wide).
- [ ] Folding with an unsaved boat edit keeps the open boat and its edit (the Back then discards it).

Yours, not additions: the bar in the strip on both Duo screens, side by side, the bigger calendar and boats, and the 2k
under each seat name.

## Deviations (where the build differs from the plan, and why)

- **An eight scrolls sideways in the wide pane.** At the phone's spacing an eight needs about 760 points; the boat page
  has about 696 beside the list. Making it fit would mean a narrower list (about 236 points) that cuts the boat tiles'
  words, or smaller seats. I kept the list and tiles readable. Fours and pairs fill the pane. If you want the eight
  fully visible, say so and I will choose which to give up.
- **Wide coach Calendar: the days come before the announcements.** Beside the month, the chosen day(s) come first, then
  announcements and challenges. On the phone the announcements and challenges are above the days.
- **Wide Volume has no pinned "you" row.** The rank card at the top of the board shows your place instead.
- **Test results: the chosen tile can start below the fold.** The "Best in your group" cards are stacked above the test
  tiles in the left column, so the chosen test's tile can be below them until you scroll.
- **Boats in the pane:** new boats and water sessions still open over the whole window, as on the phone, rather than in
  the pane.
- **Known and left alone:** in the pane and when folded, the colour swatches at the end of the Colour row stop before the
  bar (the phone lets them run to the edge).
