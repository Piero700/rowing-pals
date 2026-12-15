# Web review, Phase 1: test checklist

Decision 129 in `docs/design/v2-decisions.md`. The review is in `docs/reviews/2026-12-15-web-review/`; this covers its
section B. It changes the coach web app (rowingpals.com/coach) and the rower page (rowingpals.com/go). Nothing changed in
the iPhone app and there is **no SQL to run**.

Claude checked the pages in a browser with made-up club data, not with your account. So the checks with your own club
(sections 2, 3 and 4) matter most.

**What you need**

- A laptop with Chrome or Safari, signed in to rowingpals.com/coach as a **coach**.
- A second account in the same club that is a **rower**, for rowingpals.com/go.
- An iPad for section 5, and an Android phone for section 6 if you can borrow one. If not, skip those and say so.

| Section | What | Minutes |
| --- | --- | --- |
| 1 | Icons and words | 5 |
| 2 | This week (the home) | 5 |
| 3 | Calendar, races and Share week | 10 |
| 4 | Registers and the numbers | 10 |
| 5 | iPad, big screen and keyboard | 10 |
| 6 | The rower page, /go | 10 |

Before you start, reload each page once (**Cmd + R**) so the browser drops the old version.

## 1. Icons and words

1. Open **rowingpals.com/coach**.
   - [ ] The browser tab shows the Rowing Pals app icon, and its title is **This week · Rowing Pals Coach**.
   - [ ] **Boats** in the side bar is a rowing boat with oars, not a sailing boat.
2. Click **Calendar**, then **+ Add** (top right).
   - [ ] The menu lists Session, Gym session, Mixed gym session, Announcement, Challenge, Club test day, Erg session, Outing,
     Race and Other event. The icons match the iPhone app.
3. Click through every page in the side bar.
   - [ ] Nowhere says "practice", "workout", "land session", "Getting faster", "Coming less" or "Log out".

## 2. This week (the home)

1. Click **This week** in the side bar.
   - [ ] There is no line about you, the coach, unless you also row and have answered.
   - [ ] If you are the only coach, there is no **Assign to…** and no Coach filter.
   - [ ] If you own the club and it has no term dates or no squads, a **Set up your club** card shows at the top. It
     goes once both exist.
2. Look at the **Answered next week** number, then open Who's available (Calendar → **Who's available** → **Next week**).
   - [ ] Both give the same number. A rower counts only after answering **every** session they were asked about.

## 3. Calendar, races and Share week

1. Click **Calendar** → **Week**.
   - [ ] Each session shows ✓ can come, ✕ can't and ? no answer.
2. Click **Month**.
   - [ ] Each day with something on shows a dot and the same three numbers, with a key under the month. No title is cut off.
3. Go back to **Week**, choose a squad in **Squad: All**, then click **Who's available**.
   - [ ] It opens on the week you were looking at, with the same squad chosen.
4. In the Calendar, click a race that asks rowers if they can race.
   - [ ] It shows can race, can't and no answer, with **Crew boats**.
   - [ ] **Remind** opens a message that names the race. Close it without sending.
5. Click **Share week**.
   - [ ] **Copy picture** works, and the picture pastes into WhatsApp. On a laptop it is the first button, with a
     line saying to paste it into your WhatsApp group; on an iPad **Share** comes first.
   - [ ] **Close** takes you back to the page you came from.

## 4. Registers and the numbers

1. Find a session from the last week that ended more than two hours ago and has no register.
   - [ ] **This week** has a line for it with **Take register**.
2. Click **Take register**, mark everyone and click **Save register**.
   - [ ] The line is gone when you return to **This week**.
3. Pick one rower. Count their Present, Late and Absent marks over the last 4 weeks by hand. Leave out Excused.
   - [ ] **Rowers** shows the same "n of m" and percentage under **Attendance · 4 wks**, and so does the rower's own page.

The web now counts register marks only. The iPhone may show a different figure where it also counts posted sessions.

## 5. iPad, big screen and keyboard

1. On the iPad, open a register, the Calendar and a boat.
   - [ ] Every button is easy to hit first time with a finger.
   - [ ] **Save register** stays on screen while you scroll.
2. On a wide monitor, open **Rowers** and **Compare**.
   - [ ] The tables fill the width.
3. On the laptop, open **Calendar** and press **Tab** several times.
   - [ ] A blue ring shows where you are at every step.
4. Open **Boats**, then open a session and add a new boat without naming it.
   - [ ] It is called **Untitled 4−** (or whichever type you pick).
   - [ ] The small ⓘ beside **Boat type** and **Rigging** opens and closes its explanation.
   - [ ] Back in Boats, the session lists **Available, not in a boat yet** with the right people.

## 6. The rower page, /go

Sign in to **rowingpals.com/go** on a phone as the rower.

1. Look at the top.
   - [ ] It says **Your week** and the club's name.
2. Look at a session that has already started this week.
   - [ ] Its answer buttons are grey, and it says your answer can't change now.
3. Tap **Next week**. Turn on Airplane Mode, then tap **Available** on a session.
   - [ ] The answer stays chosen, and it says you're offline and to keep the page open.
4. Turn off Airplane Mode without leaving the page and wait a few seconds.
   - [ ] The message goes. Reload: the answer is still there.
5. Tap **Account**, then the browser's back button.
   - [ ] You return to your week.
6. On Android, open Chrome's ⋮ menu → **Add to Home screen**, then open it from the home screen.
   - [ ] It has the Rowing Pals icon and opens full screen.
