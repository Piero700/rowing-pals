# Quiet sessions, the weekly question, asking for a crew, and the cox's boats

Decision 131, approved by the user 2026-12-15 ("make all 3 … I'd like for a Cox to see what the boats in a week are").

## How a week should work

The coach sets up the usual week, repeating. Each week rowers say which sessions they can make. The coach makes boats
from who is available and publishes them; each rower is told their boat. Nobody is alerted about an ordinary session
being added, only reminded before it.

## 1. New sessions are silent

- A new practice, outing, erg session or gym session sends no alert, from the iPhone or the web. It is in the Calendar.
- Alerts stay for: boats, races and events, a session changed or cancelled, announcements, the reminder.
- The reminder goes 2 hours before, to everyone it is for who has not said Can't. A session set less than 2 hours
  ahead reminds at once, and the alert says how long is left.
- An erg workout that is not part of a session rowers answer for gets a reminder too: 2 hours before its start time, or
  from 08:00 on the day when it has none. Not when a session's own reminder already covers that time, and not once the
  rower has posted it. Settings → "Workout reminders" (the old "New workouts" switch) turns these off.

## 2. The weekly question

- Once a week at 18:00 (London time) on the club's day: "Say which sessions you can make next week."
- Only to rowers with a session next week they have not answered. Nothing if the week has no sessions.
- The coach picks the day, or Off: iPhone Settings → Club · coaches, web Club page. It starts on **Friday**.
- Once per club per week, even if the day is changed after it went.
- Tapping it opens the Calendar. "Practice reminders" in a rower's Settings turns it off too.

## 3. Ask for a crew

- From **Who's available**, for the picked session: **Ask for a crew** → the boat (8+, 4+ …) → who to ask → Send.
- Anyone the session is for can be asked. Those who have not answered are ticked to start with; those who said Can't
  are listed, not ticked.
- The alert: "We want to send out an 8 tomorrow at 06:00. Are you available?" It opens the session, which shows the
  same question above Available · Can't.
- **The answer is the session's own answer.** There is one answer per rower per session, so boats, Who's available and
  the register agree.
- The coach sees "Asked for an 8 · 3 of 9 available" under the session, with each name and answer.

## 4. The cox's boats

- A **cox** is someone whose side is Cox in Edit profile.
- For each coming session with published boats a cox sees their own boat first, then the other boats going out, with
  their crews. The Calendar has **Boats this week** for the open week.
- Settings → Boats → "Boats in Calendar": **Only my boat** or **Every boat** (the start). `/go` has it on Account.
  Kept on that phone or browser, like the coach's version of this setting.
- Boats the coach has not published are never shown. Nothing else from the coaching side is shown.

## Approaches

Answers to a crew request could have been a list of their own. Rejected: two answers for one session can disagree.
The database change could have been edited into `2026-12-15-web-phase-2.sql`. Rejected: that file may already have been
run, so this is a second file that runs after it either way.

## Order

`docs/migrations/2026-12-15-attendance-and-crews.sql` runs after `2026-12-15-web-phase-2.sql`, then `send-push` is
deployed. Until then the web hides Ask for a crew and the day picker, so it can go live first.
