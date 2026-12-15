# Main website refresh (decision 134)

**Why:** the website showed old boats and missed months of features, and nothing on it led to the coach site.

**Keep:** the website's own look, spacing, sizes and type. No pricing. No gradients.

**Approaches:** the coach site could have had only a home page section, only its own page, or both. Chosen: a section on the home
page, and a sign-up page (`/coaches/`) that sells further, because the user asked for a funnel after "sign up".

**Parts**
- Boats: rendered from the coach web app's `RaceBoat` into `assets/boats.js`, so they can't drift from the app.
- Home: corrected leaderboard, library photo and calendar copy; tiles for the rower's week, rowing in turns and interval reps;
  the coach site section (six screens drawn in HTML with made-up names); two new questions.
- Accounts: Sign in / Create account open a chooser, coach or rower, each going to its own site.
- `/coaches/`: pick what eats up your week, see those screens, get started. Steps are in the address so Back works; every step can
  be skipped; without JavaScript the whole page shows. Nothing is stored.
- Support: corrected leaderboard answer, how to get into the coach site.

**Left alone:** Privacy and Terms text (it matches the iPhone app word for word), App Store PNGs and `og.png`.

**Before going live:** rowingpals.com still runs on the test database, so accounts made now may not survive the launch.
