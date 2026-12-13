# Who's available by group, boats inside the practice: phone test checklist

Decision 123 in `docs/design/v2-decisions.md`. No database change is needed.

**What you need**

- A **coach** account in a club.
- At least three practices **next week** (Calendar → **Add** → Practice).
- A few **rowers** in the club. Between them, cover **men and women** and **novice and senior**: each rower sets this in Settings → their profile → **Gender** and **Level**.
- At least one rower whose side is **Cox**.
- Your own **Piero** account works as one rower, signed in on a second phone or one after the other.
- A few of them should answer **Available** or **Can't** to next week's practices from their Calendar.

## 1. Install the build

From Xcode: plug the iPhone in, choose it at the top of the Xcode window, and press **▶ Run**.

## 2. The week by group (coach)

1. Sign in as the **coach** and tap the **Calendar** tab.
2. At the top right, tap the round button with **two people and a tick** (Who's available).
3. Make sure **Next week** is chosen at the top.
   - [ ] Above **At a glance** there is one card per group, in this order: **Senior men** (orange dot), **Senior women** (green dot), **Novice men** (teal dot), **Novice women** (pink dot). A group with nobody in it isn't shown.
   - [ ] Each card has the practices across the top, as a day over **AM** or **PM** (for example **Mon** over **AM**).
   - [ ] Each card has one row per rower, with a short name (for example **Tom A.**).
   - [ ] Each rower's row shows **✓** in green for Available, **✗** in grey for Can't and **–** for no answer yet.
   - [ ] The grey strip at the bottom of each card says **Can come**, with a number under each practice. The number matches the ✓ ticks in that column.
4. Tap the **Senior men** heading (the row with the orange dot and "N rowers").
   - [ ] The rowers' rows close. The practice headings and the **Can come** strip stay, and the arrow on the right turns.
   - [ ] Tap it again: the rows come back.
5. Tap a practice heading (for example **Wed** / **PM**) in any card.
   - [ ] That column turns light blue in every card, and its heading text turns blue.
   - [ ] The session below **At a glance** changes to that practice.

## 3. Rowers who weren't invited

1. On the Calendar, tap one of next week's practices to open it. Set it for **one squad only** (under **Squads**), then tap **Save**.
2. Go back to **Who's available** (the round button with two people and a tick).
   - [ ] Rowers outside that squad have an **empty square** in that practice's column (no ✓, ✗ or –).
   - [ ] **Can come** for that practice counts only the squad's rowers.

## 4. The picked practice: Available only

1. In **Who's available**, look under the picked practice's name.
   - [ ] There is one heading, **Available**, with a number. There is no **Can't make it** and no **No answer yet**.
   - [ ] Under it, one card per group with someone available. The group's heading says **"N of M"** (how many can come out of the group's rowers).
   - [ ] Each person shows their side (**Stroke side**, **Bow side**, **Both**) on the right, then a green **✓**.
   - [ ] A cox shows a small rounded **COX** pill on the right instead of a side, lined up with the other rows' text.
   - [ ] Nobody who said **Can't** or hasn't answered is in the list.
2. Tap a group heading here (for example **Senior women**).
   - [ ] Its names close; tap again and they come back. The cards in the week above don't change.
3. Tap a name.
   - [ ] That rower's page opens. Swipe back from the left edge to return.
4. Under the list:
   - [ ] **Plan boats for this session** is the same glass button style as other buttons in the app.
   - [ ] The note under it says: "Only available rowers are offered when you crew the boats. The boats are saved into this practice, so nothing new is added to the calendar."

## 5. Boats planned stay inside the practice (coach)

1. In **Who's available**, tap **Plan boats for this session**, crew at least one boat, and tap **Save**.
2. Go back to the **Calendar** and tap that practice's day in the month.
   - [ ] The day shows **one** practice card, not a practice and a separate "Water" card.
   - [ ] Inside the practice card there is a row with a boat icon, **Boats**, and a line such as "1 boat crewed · 4 rowers · not sent".
   - [ ] Tapping that row opens the boats. Tapping the top of the card still opens the practice.
   - [ ] The day's chip in the month is still **one** chip for that practice, with the same ✓ number.
3. If a land session is timed inside a practice (for example a workout at 07:30 in a 07:00–08:30 practice):
   - [ ] It shows as a **Land session ·** row inside the practice card, not as a card of its own. Tapping it opens the workout.

## 6. The rower sees their seat inside the practice

1. Sign in as a rower who is seated in the boat from step 5, tap the **Calendar** tab, and tap that day.
   - [ ] The practice shows once, with a line under it in blue: **"You're at stroke in M1 four"** (your seat and boat).
   - [ ] There is no separate water row for it.
   - [ ] Tapping the blue line opens the boats. Tapping the practice's name opens the practice. **Available · Can't** still work.
2. As a rower who is **not** in a boat (if the coach's club shows you the session), the line reads **Boats planned** in grey.

## 7. The share picture

1. As the coach, on the **Calendar**, tap the round **share** button at the top right (Share week).
   - [ ] The practice with boats is **one** line. Its second line reads "Boathouse · Boats planned · meet 06:15" (your place and meet time; with no meet time, just "Boathouse · Boats planned").
   - [ ] There's no separate **Water** line for it.

## 8. The web page

1. On a computer, open **rowingpals.com/go**, sign in as the seated rower, and look at that week.
   - [ ] The practice shows once, with your seat ("You're at stroke in M1 four") in blue under its name. There's no separate water row.
   - Note: rowingpals.com builds from its branch on Netlify. Until that branch is switched to `main` (see the top of `docs/production/web-launch.md`), the live page won't have this change yet.

## 9. A cancelled practice keeps its boats

1. As the coach, open the practice from step 5, tap **Cancel practice**, and confirm.
2. Look at its day on the Calendar.
   - [ ] The cancelled practice shows struck through, and the water session now shows as its **own** card, so it doesn't vanish.

## 10. iPhone Duo

1. On the Duo **folded**, repeat sections 2 and 4.
   - [ ] They look as on any iPhone.
2. **Open** the Duo and repeat sections 2, 4 and 5.
   - [ ] The same content, bigger, with nothing added.

## Built beyond the canvas (please check these too)

- [ ] A **Not set** group (grey, no dot) holds rowers with no gender on their profile, so nobody is left out.
- [ ] With more than **9 practices** in the week, the ticks scroll sideways inside each card. The names stay put.
- [ ] Rowers not invited to a practice get an **empty square** there (section 3).
- [ ] Land sessions timed inside a practice also become a row in the coach's practice card (section 5, step 3).
