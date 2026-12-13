# Coach web app (rowingpals.com/coach): test checklist

Decision 124 in `docs/design/v2-decisions.md`. Spec `docs/superpowers/specs/2026-12-13-coach-web-app-design.md`, plan
`docs/superpowers/plans/2026-12-13-coach-web-app.md`.

You asked for everything to be built and then tested once, so this is **one file with a section per phase**. Each phase
adds its section when it is built. Section 0 is the setup (Redirect URL, signing in) and Phase 0's checks. No iPhone is
needed: everything here runs in a browser on a laptop or an iPad. The data is the **staging** data, the same as the
phone.

**What you need**

- A laptop with Chrome or Safari, and an iPad if you have one.
- A **coach** account (a member of a club who is a coach), and a second account that is **not** a coach but is in a
  club (a rower). Your own **Piero** account can be the coach, and a second account the rower.
- One account that is the **owner** of a club but is **not** marked as a coach (for the "make myself a coach" check). If
  you don't have one, skip that check and say so.
- One brand-new account (no club) for the "create a club" check. Use a new email address.
- Google sign-in on the account you want to try it with.

## 0. Setup, then Phase 0

### 0.1 Allow the coach address to sign in (do this first)

Sign-in fails with "redirect URL not allowed" until this is done. It is also written, with the production step, in
`docs/production/web-launch.md`.

1. Open https://supabase.com/dashboard and click the **staging** project.
2. In the left bar click **Authentication**, then **URL Configuration**.
3. Under **Redirect URLs** click **Add URL**, type `https://rowingpals.com/coach/` (with the slash at the end) and click
   **Save URL**.
4. Click **Save changes** at the bottom of the page. Leave **Site URL** as it is, and leave `https://rowingpals.com/go/`
   in the list.
5. **Only for local development** (not needed to test on rowingpals.com): click **Add URL** again, type
   `http://localhost:5173/coach/`, click **Save URL**, then **Save changes**. 5173 is Vite's default port for
   `npm run dev:coach`; if Vite prints another port when it starts, add that one instead.

### 0.2 Open the page

1. On the laptop open https://rowingpals.com/coach/ (the slash at the end).
   - [ ] You see **Sign in**, with **Email or username**, a password box, **Sign in** and **Continue with Google**.
2. Open https://rowingpals.com/coach/anything.
   - [ ] It shows the same screen, not an error page.
3. Open https://rowingpals.com/go/.
   - [ ] The rower page still works exactly as before, and has no link to the coach page.

### 0.3 Sign in three ways (coach account)

There is no sign-out button until the Profile phase, so between each one use a private (incognito) window, or clear the site's data for rowingpals.com.

1. Type the coach's **email** and password, click **Sign in**.
   - [ ] You land on the coach pages with the side bar on the left (section 0.7).
2. In a fresh private window type the coach's **username** (not the email) and the password, click **Sign in**.
   - [ ] Same result.
3. In a fresh private window click **Continue with Google** and choose the Google account that belongs to the coach.
   - [ ] You come back to `https://rowingpals.com/coach/` signed in, not to `/go/` and not to an error.
4. Type a wrong password.
   - [ ] A red message appears under the button and you stay on the sign-in screen.

### 0.4 A member who is not a coach

1. Sign in as the **rower** (in a club, not a coach).
   - [ ] The page says **The coach pages are for your club's coaches.**
   - [ ] Under it: **Ask your club's owner to make you a coach.**
   - [ ] There is no **Make me a coach** button.
2. Click **Go to the rower page**.
   - [ ] It opens `/go/`.

### 0.5 An owner who is not a coach

1. Sign in as the club **owner** who isn't marked as a coach.
   - [ ] The page says **The coach pages are for your club's coaches.** and has a **Make me a coach** button.
2. Click **Make me a coach**.
   - [ ] The coach pages open (the side bar). Reload the page: you stay in.
   - [ ] On the iPhone (or in the app) the same account now has the coach tabs. (Skip if no phone is to hand.)

### 0.6 A new account creates a club

1. Click **Create account** on the sign-in screen and make an account with a new email. Confirm the email if asked.
2. Sign in. Fill in the username and birth date screens if they appear.
   - [ ] You see the club screen with **Create a club** (and the option to join one).
3. Click **Create a club**.
   - [ ] The form has **Club name**, **Location**, **Who can join**, **Club focus**, **Description** and **I coach this club**.
   - [ ] **Create** is greyed out until the club name is filled in.
4. Type a club name, leave **I coach this club** ticked, click **Create**.
   - [ ] The coach pages open, and the side bar's top says **Coach · ** and your club's name.
5. Try it again, but click **Back** instead of **Create**.
   - [ ] You return to the club screen without making a club.

### 0.7 The side bar: laptop, and iPad both ways

1. On the laptop, with the window wide (1,024 pixels or more across):
   - [ ] The side bar on the left shows **Rowing Pals** and **Coach · (club name)**, then icons with names: **Needs you**,
     **Calendar**, **Boats**, **Workouts**, **Rowers**, **Compare**, then a gap, then **Announcements**, **Notepad**,
     **Club**, and your name (**Profile**) at the foot.
   - [ ] The item you are on is tinted blue. Click each one: the title at the top changes to match, and the address
     in the bar changes (`/coach/calendar` and so on). Each is an empty placeholder for now.
2. Drag the window narrower than 1,024 pixels.
   - [ ] The side bar shrinks to icons only; the names are gone but each icon still works and is tinted when picked.
3. On the iPad held **sideways** (landscape):
   - [ ] The side bar shows icons with names, as on the laptop.
4. On the iPad held **upright** (portrait):
   - [ ] The side bar is icons only. Tap each one: it opens the right page and every icon is easy to hit (nothing is
     tiny or needs a hover).
5. Rotate the iPad back and forth on one page.
   - [ ] The page stays where it was; you are not sent back to the start.

### 0.8 Reload and the back button

1. On **Boats**, reload the browser.
   - [ ] You are still signed in and still on **Boats**.
2. Click **Calendar**, then the browser's **Back** button.
   - [ ] You return to **Boats**.
