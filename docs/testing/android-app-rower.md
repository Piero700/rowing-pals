# Android app, rower side: phone checklist (2026-12-23)

Branch `claude/android-app`, app in `android-app/`. The test build talks to **staging** (Rowing-Pals-Dev), never to the live
server, so sign in with a staging account. Everything so far was checked in a browser with made-up data; this is the first
time it runs on a phone.

## 1. Install
1. On the Android phone, open the build's link or file (`rowing-pals-android-test.apk`) and tap **Download**.
2. Open it. If Android says it can't install unknown apps, tap **Settings**, turn on **Allow from this source**, go back.
3. Tap **Install**, then **Open**. If Play Protect asks, tap **More details → Install anyway** (it isn't from the Play Store).
   - [ ] The app opens on the sign-in screen, in dark mode.

## 2. Sign in and set up
- [ ] Sign in with a staging email and password, and with a username. A wrong password says so.
- [ ] Creating an account sends a code by email, then asks for date of birth, club and level.
- [ ] After setup the tour runs once: 5 cards, each pointing at the right tab.
- [ ] "Continue with Google" returns to the app signed in. (May need a staging setting first; note what happens.)

## 3. Read the erg monitor (the part most likely to need fixing)
Photograph real PM5 screens, or the pictures in `docs/ocr-samples` on another screen.
- [ ] Log → Together: the monitor photo, then the selfie, are taken **one after the other** (the iPhone takes both at once).
- [ ] A 2k: metres, time, split and rate match the monitor. Write down any that don't, with the photo.
- [ ] An interval workout: every rep is right, and Review asks "intervals or one piece?".
- [ ] Two photos of one long workout from the library join into one piece, in order.
- [ ] A photo with no monitor goes under Photos, not as a piece.

## 4. Post, look, change
- [ ] Post session shows progress, then the post is first on the Feed with both photos.
- [ ] The same post looks right in the iPhone app.
- [ ] ⋯ → Edit: change the caption, Save post. Change something, go back: "Save your changes?" appears.
- [ ] ⋯ → Make private, Make visible, Delete post.
- [ ] React, comment, and tag someone you trained with.
- [ ] Rowed in turns with a second account: that account sees **Check your splits** and can correct a rep.

## 5. The other tabs
- [ ] Rankings: Volume, Test results, Challenges. Change the group.
- [ ] Calendar: today's week is open. Available / Can't sticks after you close and reopen the app.
- [ ] Profile: personal bests, predictions and streak match the iPhone for the same account.
- [ ] Season Wrapped opens and Share puts a picture into WhatsApp.
- [ ] Your club, finding people, follow requests.
- [ ] Settings: Light mode, Watts, Edit profile, Profile visibility, Your bests, Show the tour again.

## 6. The phone itself
- [ ] The Back gesture works on every screen and never closes the app by surprise.
- [ ] The keyboard never covers the box you're typing in (Review, comments, Edit profile).
- [ ] With the phone's largest font size, nothing important is cut off.
- [ ] No signal: screens say what went wrong and Try again works.

## Not in this version
Coach tools (use rowingpals.com/coach), alerts and their settings, Apple's on-device check for sensitive photos (Android has no
equivalent), and Sign in with Apple.

## Added or different from the iPhone: keep or drop
- Leaving Review asks before throwing the session away.
- **Log it** on an erg event.
- The hold-a-post menu and ⋯ menu are sheets from the bottom.
- PB history shows your real 2k and 5k prediction; the iPhone still has an old placeholder card there.
- Posted-for-you is a **Check your splits** row with "Posted for you by …" under it.
