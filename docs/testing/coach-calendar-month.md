# Coach Calendar month like the rower's: phone test checklist

Decision 122 in `docs/design/v2-decisions.md`. You need a **coach** account with a few practices this
month, and ideally one or two **rowers** in the club who have answered Available / Can't (your own
**Piero** account works as the rower, signed in on a second phone or one after the other). No database
change is needed.

## 1. Install the build

From Xcode: plug the iPhone in, choose it at the top of the Xcode window, and press **▶ Run**.

## 2. The month (coach, phone)

1. Sign in as the **coach** and tap the **Calendar** tab.
   - [ ] The top card looks like the rower's Calendar: the month name with **‹ ›** arrows, the weekday
     letters, and this week **opened** in a darker strip with today's number in a blue circle.
   - [ ] Each practice this week is a small chip under its day: the start time, the session's icon and a
     green **✓** with a number.
   - [ ] Days with nothing say **Rest**.
   - [ ] The key under the month reads **● Session  ● Race  ✓ Available**.
2. Compare a chip's number with that practice's page (tap the practice in the day below the month).
   - [ ] The number on the chip is how many said **Available** on the practice page.
3. As the rower, answer **Available** to one of this week's practices. As the coach, pull down on the
   Calendar to refresh.
   - [ ] That chip's number goes up by one.
4. If there's a race this week (or add one: **Add** → Race), look at its day.
   - [ ] It shows a chip saying **Race** with a flag, first in that day, and a **✓** number of how many can race.
5. Cancel a practice (open it → Cancel practice), then come back.
   - [ ] Its chip is gone from the week.

## 3. Moving around

1. Tap any day in **another week**.
   - [ ] That week opens into chips and the one you were on closes; the day list below shows the day you tapped.
   - [ ] A **Today** button appears next to the arrows. Tap it.
   - [ ] This week opens again and today is picked.
2. Tap **›** to go to next month.
   - [ ] The month changes and its first week is open (today's week if today is in it).
   - [ ] Chips for that month's practices appear after a moment.
3. Tap a faint day of the next or previous month in the first or last row.
   - [ ] The month changes to that month with that day's week open.

## 4. Unchanged

- [ ] Under the month: the note "Weeks start on …: change it in Settings. Tap a week to open it.", then the
  day sections with **Add**, announcements, challenges and upcoming races as before.
- [ ] The rower's Calendar looks and works as before.
- [ ] On an iPhone Duo (if you have one) the open Calendar still fills the screen with the big month, as before.

## Built beyond the brief (check these too)

- [ ] Weights, mixed and land sessions set on their own show a stopwatch chip with no number (they don't ask
  for answers); water sessions show a water chip with no number.
- [ ] Days of the months either side, shown faint in the first and last row, now get their chips too when their
  week is opened.
