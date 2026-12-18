---
name: rp-ux-review
description: Walk through a Rowing Pals screen or web page as a rower or coach would and check that it makes sense, down to the smallest detail. Use after any change to an iPhone screen, the coach web app, /go or the website, before saying the work is done; when the user types /rp-ux-review; or when the user asks whether something is easy to use, intuitive or makes sense.
argument-hint: "[screen or page, e.g. 'coach calendar add outing' or '/go week']"
---

# Usability review

The user's rule (2026-12-18): **the app has to make sense.** The UI and UX are as important as any
feature, on the app and the websites, and every detail, however small, matters. A screen that works
but confuses people is not finished. This review is how that rule is checked, every time.

Do it by **using** the screen, not by reading the code. If you could not run it, say so and stop
short of a verdict.

## 1. Who and what

Write two lines before looking at anything:

- **Who** uses this: a rower, a coach, a cox, a club admin; on an iPhone, an iPhone Duo, a laptop or
  a phone browser; new to the app or using it every day. Pick the least experienced realistic person.
- **What they came to do**, as one or more real tasks in their words, e.g. "say I can't make
  Thursday", "move Tuesday's outing to Wednesday", "post my 2k", "see who is coming tomorrow".

## 2. Get it running

- **iPhone:** build and run in the simulator as in `/rp-verify` steps 1–3. Check the Duo too when the
  screen has a wide layout (`…WideView`).
- **Coach web app or /go:** start the local build with `preview_start` (`coach-web` or `rower-web` in
  `.claude/launch.json`); it uses staging. **Never push to `main` to test** (Netlify credits). If the
  page needs a sign-in and no test account is recorded in the project, ask the user to sign in in the
  browser pane.
- **Website:** the `website` or `marketing` server.

Take a screenshot at every step of each task. Check dark and light.

## 3. Walk each task, end to end

Do the task as that person would: tap, type, go back, change your mind, cancel. Note every moment
of doubt, however small: a pause, a second look, a wrong tap, a word you had to think about.

## 4. Check every item

Mark each **pass** or **finding**, with the screenshot or the exact text as evidence.

**Makes sense at a glance**
- Within three seconds it is clear where you are, what the screen is for, and the one main action.
- The title says what the screen is. There is one filled main action (on the web, at most one
  filled blue button per page header).
- Nothing on screen needs explaining in chat; if it does, the screen is wrong, not the user.

**Words**
- Only the app's vocabulary (CLAUDE.md: split, rate, piece, segment, session, erg; on the web
  session / outing / erg session / gym session, Answered vs attendance). UK English, metres.
- Sentence case, short, no internal or code names, no jargon. The same thing has the same name on
  every screen, app and web.
- Buttons say what happens ("Save session", "Cancel session"), not "OK" or "Submit".

**State is visible**
- What is selected, saved, unsaved, sent, published or changed since published can be seen.
- Before anything notifies people, the screen says who will be notified.
- Dates say which day (and which week), never just "Tuesday" when two Tuesdays are on screen.
- Loading, empty and error states exist and help: an empty state says what to do next; an error
  says what went wrong and how to fix it. Errors are never hidden behind `.guidance()`.

**In control**
- Back, Cancel and Undo are easy to find. Every screen swipes back from the left edge.
- Destructive actions are red and confirmed; the confirmation names what will be lost.
- Leaving with unsaved changes asks first. Pull to refresh never shows a cancelled refresh as an
  error.

**Least effort**
- Fewest taps for the common case; sensible defaults (e.g. an end time two hours after the start).
- Times are typed with `DurationTextField`; the right keyboard appears; nothing is typed twice.
- The person's own group, club or week is already picked.

**Fits the hand and the screen**
- Tap targets: 44 pt in the app, 44 px on /go at phone size, at least 24 px in the coach web app.
- Nothing is cut off, overlapped or squeezed: long names, big numbers, large Dynamic Type, the
  smallest iPhone, the tab bar or rail never covering content (`tabBarPlacement.scrollBottom`).
- On the web: no sideways scroll at 400 px, a visible focus ring, keyboard works.

**Consistent with the rest of the app**
- Same pattern as similar screens: grouped rows, Save top right, `CardLinkRow` at a card's foot,
  red destructive rows, the same sheet and picker styles.
- Every colour in its job (CLAUDE.md palette), tokens only, no gradients, monospaced numerals,
  real glass, realistic race-graphic boats.
- Nothing from `docs/design/rejected-looks.md` has come back.

**The small details**
- Alignment, spacing on the 8-point grid, equal gaps, matching corner radii, icon sizes and
  weights, truncation, plurals ("1 rower", not "1 rowers"), punctuation, capitalisation.
- VoiceOver labels on icon-only buttons; contrast in light mode; Reduce Transparency fallback.

## 5. Fix, then report

- Fix every finding that is inside the change being reviewed, **including the small ones**. Never
  drop a finding as "minor".
- A finding outside the change, or one that needs a design decision, goes to the user as a question
  card (AskUserQuestion) with a recommendation; do not decide it silently.
- Re-run the tasks after fixing.

Report as a table, then a one-line verdict:

| Task / area | What I checked | Finding | Fixed? |
|---|---|---|---|

Include the before and after screenshots for anything fixed. Say plainly what was **not** checked
(e.g. "no Duo available", "couldn't sign in to the coach web app") instead of implying it passed.
