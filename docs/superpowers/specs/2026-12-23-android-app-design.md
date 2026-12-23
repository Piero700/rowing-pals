# Android app: design

Asked for by the user on 2026-12-23 ("can you make an android version of this app"). They chose React Native from
three ways of building it. Status: the approach is decided; everything marked *my call* is open to change.

## Why and for whom

Rowers with Android phones can answer sessions at rowingpals.com/go but can't post an erg session, see the feed, or be on
the rankings from an app. This gives them the rower version of Rowing Pals. Same accounts, clubs, posts and database as the iPhone app.

**Success:** a UEA BC rower with an Android phone signs in with their existing account, photographs the monitor and themselves,
checks the numbers, posts, and an iPhone rower sees the post in the feed and on the boards.

## Approaches

1. **React Native with Expo (chosen).** One TypeScript code base beside `web/`, reusing its tested rules: sign-in, the week,
   answers, predictions. The glass look is close to the iPhone's, not identical.
2. Kotlin and Jetpack Compose. The most native result, but every rule is written a third time.
3. `/go` in an Android wrapper. Quickest, but no posting, feed, rankings or profile.

## Order of work

Everything in the rower app is the goal; this is the order, not a cut.

1. Monitor reader and its tests (the riskiest part).
2. App frame: tokens, glass, tab bar, sign-in, create account, username, date of birth.
3. Feed, post, comments, reactions.
4. Log: monitor photo, selfie, Review, post.
5. Rankings (Tests, Metres, Challenges), Calendar, Profile.
6. Club search and hub, Settings, people lists, follow requests, edit post, season wrapped, rowing in turns, share pictures.
7. Alerts. Needs a server change, so not before Apple has decided on 1.0 and the user says yes.
8. The coach version. Until then a coach uses rowingpals.com/coach.

## How it is built

- **Where:** `android-app/`. The iPhone app, `web/` and the database are not changed by this work.
- **Shared code:** pure modules are imported from `web/src` (`auth`, `rules`, `week`, `paceEngine`), not copied. A change there
  must keep the Android tests passing.
- **Monitor reader:** a small Kotlin module of our own calls Google's on-device text recogniser (bundled, works offline, no cost per
  image). `MonitorParser`, `MonitorParser+CloserLook` and `ScreenOrder` are ported line for line to TypeScript with their Swift
  tests, so both apps apply one set of rules. Readings are turned into the iPhone's coordinates (0 to 1, y upward).
- **Look:** v4 canvas sizes and the current palette, from one tokens file. Dark first. Roboto in place of SF Pro
  (*my call*: it is the Android system font), always with tabular figures. No gradients except the glass rim.
- **Back:** Android's back gesture and button take the place of the iPhone's edge swipe.
- **Keys:** `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` from a gitignored `.env`. Test builds use staging.
- **Sign-in:** email or username, and Google. Apple sign-in isn't offered on Android (*my call*); someone who made their account with
  Apple uses Forgot password with that email.
- **App id:** `com.rowingpals.android` (*my call*; it can't change after the first Play upload).

## Not in this work

Coach tools, erg Bluetooth, water logging, any migration, any deploy, publishing on Google Play.

## Risks

- Google's recogniser misreads different digits from Apple's. Checked against `docs/ocr-samples` on Android before the Log screens
  are called done; the "doesn't add up" re-read and Review stay as the safety net.
- Google Play asks new personal developer accounts for 12 testers over 14 days before publishing.
