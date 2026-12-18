# Rowing Pals: website handoff

Read this first. It explains the app, the website as it stands, what's still to do, and where
everything in this bundle lives.

Prepared 5 November 2026 from the Rowing Pals project (iOS app, SwiftUI + Supabase).

---

## 1. What Rowing Pals is

An iOS social app for rowers, built for UK university rowing first.

- A rower finishes an **erg** piece (indoor rowing machine) and posts it as **two photos taken at
  the same moment**: the rear camera on the erg monitor and the front camera on themselves.
- The app reads the numbers off the monitor photo **on the phone** (Apple Vision OCR, nothing
  sent to the cloud). Those numbers feed the **feed**, the **profile**, **personal bests** and the
  **leaderboards**. Because every score comes with a photo of the monitor, leaderboards can be
  trusted. That's the main selling point: *"Every metre. Proven."*
- **Erg only.** On-water logging was removed (decision 54). Don't advertise water logging.
  (Coaches can still plan water sessions and boats in the coach version.)
- **Clubs**: about 300 UK clubs are pre-loaded. Rowers join a club and see clubmates' posts,
  club leaderboards and tests.
- **Coach version** (paid): a coach runs a squad from one phone. Rowers and squads, a calendar
  with attendance, boats and line-ups, workouts and results, and a **coach notepad** for
  recording scores at the erg.

### Words to use, exactly (in the site copy too)
- **split**: time per 500 m (never "pace")
- **rate**: strokes per minute (never "cadence" or "spm")
- **piece**: one continuous effort. **session**: one training outing. **erg**: the machine
  (never "rowing machine" in UI copy).
- **novice / senior**: UK university experience level, not age.
- **UK English**: metres, not meters. Distances in metres.

---

## 2. The website as it stands (`website/`)

`website/site/` is **rowingpals.com**: one static page, **no build step, no framework**.
Plain HTML, CSS and JS. Open `website/site/index.html` in a browser to see it.

| File | What it does |
|---|---|
| `site/index.html` | The page. Sections in order: hero ("Every metre. Proven."), How it works, Rankings, Features, Coaches, Pricing, FAQ, Download, footer |
| `site/assets/site.css` | Page styles |
| `site/assets/site.js` | Interactions, scroll effects and **coach prices** (`PRICES` at the top) |
| `site/assets/ui.js` + `ui.css` | Draws the **phone mockups** in HTML/CSS. The same code renders the App Store artwork, so edit a screen here and both stay in step |
| `site/assets/*.png` | App icon, favicon, `og.png` (link-preview image) |
| `emails/` | Two Supabase auth emails (confirm account, reset password). They load the logo from `https://rowingpals.com/assets/icon-256.png` |
| `app-store/artwork.html` + `render.sh` | Renders the App Store screenshots and banners (and refreshes `og.png`) from `ui.js` |
| `README.md` | The original notes for this folder |

### Still to do before launch (known gaps)
1. **App Store buttons** are home-made placeholders with `href="#"` / `#download`. Swap them for
   Apple's official "Download on the App Store" badge and the real App Store link once the app is
   live. For now the app is in TestFlight as "Rowing Pals Beta".
2. **`/privacy` and `/terms`** in the footer link to pages that don't exist yet. Apple requires a
   public privacy policy URL, so these must be real pages. The app already has the wording
   in-app: `notes/legal/PrivacyPolicyView.swift` and `notes/legal/TermsOfServiceView.swift`.
   Use that text so the site and the app say the same thing.
3. **Coach price is a placeholder**: £9.99/month, £99.99/year. Change it only in `PRICES` in
   `site.js`.
4. **Contact addresses**: the footer uses `hello@rowingpals.com`. The mailboxes actually being
   set up are **support@rowingpals.com** (app support / Contact us) and **clubs@rowingpals.com**
   (club ownership claims), plus `noreply@rowingpals.com`. Check with the owner which one the
   site should show.
5. **A support page.** Apple needs a working support URL before external TestFlight and the
   App Store.
6. Mockup names and numbers are sample data from `design/design-brief.md`.

### Hosting and domain
- The owner holds **rowingpals.com** (registered at GoDaddy; email runs on Microsoft 365 through
  GoDaddy). At the moment the domain shows a blank GoDaddy builder page.
- Plan: host `website/site/` on **Netlify** (any static host works) and point the domain at it.
- **rowingpals.app is NOT owned.** Never use it. Everything should say `.com`.
- Deploy the site before the auth emails go live, because they load their logo from it.

---

## 3. The design (`design/`)

The website should look like the app. **Dark mode is the main design; light mode is secondary.**

### Palette (dark / light). Each colour has one job.
| Token | Dark | Light | Job |
|---|---|---|---|
| Accent.brand | `#91B8FF` | `#214FA3` | Interactive elements, links, the main button |
| Accent.records | `#C6ADFF` | `#67409B` | Personal bests, avatars, rank-hero card |
| Accent.rank | `#EFC37C` | `#84500B` | #1 leaderboard row, rank movement |
| Accent.success | `#78D7AC` | `#176A4A` | Success confirmations |
| System.error | `#FF766F` | `#C93C36` | Errors, destructive actions |
| Ink primary / secondary / faint | `#F7F8FC` / `#BBC0CE` / `#A3ABBA` | `#111723` / `#3E4C61` / `#4E5C70` | Text levels |
| Base | `#101114` | `#EDF0F5` | Page ground |
| Surface card / raised / line | `#1B1C21` / `#292C34` / `#464A56` | `#FFFFFF` / `#DCE2EC` / `#949EAE` | Cards and borders |

The full live values (type scale, spacing, radii) are in `design/design-system/Tokens.swift`.

### Type and visual rules
- **SF Pro** (system font). **Every number uses tabular (monospaced) figures**: on the web,
  `font-variant-numeric: tabular-nums`. Numbers line up in columns throughout the app.
- **Liquid Glass** (Apple's iOS 26 glass look) is part of the brand: glass surfaces have a darker
  outer edge and a bright top rim, not just a flat translucent box. `Glass.swift` and
  `GlassSurface.swift` show how the app draws it.
- 8-point spacing grid. Apple iOS type sizes.

### Files
| Path | What it is |
|---|---|
| `design/app-screens/` | **Start here for looks.** App Store screenshots (`01-proven` … `10-coach-calendar`), banners, and some dark-mode design captures |
| `design/canvas-v4/*.dc.html` | **The latest design canvas**: one HTML file per screen (Feed, Profile, Rankings, Settings, every Coach screen…). Open in a browser. Where v3 and v4 disagree, v4 wins |
| `design/canvas-v3/` | The v3 canvas. `RP Screen.dc.html` has the exact per-screen values |
| `design/rowing-pals-v3-spec.md` | Written spec of the current design |
| `design/v2-decisions.md` | Numbered product decisions. **They beat any mockup** |
| `design/rowing-pals-redesign-handoff-v2.md` | v2 spec (features and behaviour) |
| `design/design-brief.md` | Older screen-by-screen brief, plus the sample names and numbers |
| `design/design-system/` | Swift source for tokens, glass, icons and buttons (for reference, not to run) |

---

## 4. What we're working on in the app right now (`notes/`)

Status on 5 November 2026:

- **Coach notepad** (decision 96, phases NP1–NP4). NP1 and NP2 are tested and merged. NP3
  (many pieces, tests with 500 m splits, timed pieces) and NP4 (the coach's Notebook and the
  rower's Feed card for coach scores) are **built and waiting on phone testing**.
- **Editing land sessions** (decision 97): edit and re-save a land session; reps come from the
  pieces; a new compact "grouped rows" form style is on trial. Built, waiting on testing.
- **Coach version** (CV1 app shell, CV2 calendar and attendance, CV3 boats and water sessions):
  built, waiting on phone testing.
- **TestFlight**: "Rowing Pals Beta" uploaded 3 Nov 2026 (needs iOS 26.0+). See
  `notes/testflight-and-ios-support-findings.txt`.
- **Next, agreed but not built**:
  - **Club claims.** Pre-loaded clubs with no owner switch to "Approval". A rower taps
    *Claim this club*, gets a short code (for example `RP-7K3Q`) and emails
    **clubs@rowingpals.com** from their own address; the owner checks it against the club's
    published contacts and approves the claim in the app. *The website may want a short
    "Claiming your club" section or page that explains this.*
  - **Switch every `rowingpals.app` mention to `rowingpals.com`**; the in-app Contact us goes
    to support@rowingpals.com.

| File | What it is |
|---|---|
| `notes/app-project-rules-CLAUDE.md` | The app's project rules and conventions (what the app is, the vocabulary, the design system, current focus) |
| `notes/coach-notepad-build-plan.md` | The current build plan |
| `notes/coach-version-build-plan.md`, `coaching-build-plan.md`, `v2-build-plan.md` | Earlier phase plans (good for listing features accurately) |
| `notes/build-plan.md` | Overall sequencing, environments, App Store requirements |
| `notes/app-analysis-2026-11-03.md` | A review of the whole app as of 3 Nov |
| `notes/testflight-and-ios-support-findings.txt` | TestFlight status, minimum iOS, support-page needs |
| `notes/chatgpt-image-prompts.md` | Image prompts used for marketing art |

---

## 5. How to work with the owner

- **Build exactly what they ask for, in full.** No cut-down versions or placeholders passed off
  as finished. If something can't be done, say so before you build and offer the closest full
  alternative.
- Ask before adding anything they didn't ask for, and list anything you added beyond the
  request.
- Give **click-by-click instructions** for anything they must do themselves (Netlify, GoDaddy
  DNS, App Store Connect).
- Keep the site **static and simple** unless they ask otherwise, and keep the phone mockups
  coming from `ui.js`/`ui.css` so the website and App Store art stay in sync.
- No secrets are in this bundle, and none belong on the site. The app's Supabase keys stay in
  the app.
