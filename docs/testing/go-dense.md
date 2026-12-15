# Rower web page (/go), the dense look: test checklist

Decisions 127 and 128 in `docs/design/v2-decisions.md`. Spec `docs/superpowers/specs/2026-12-15-go-dense-design.md`.

The page rowers open from WhatsApp now looks like the coach web app. There is one version, at the usual address. What the
page does has not changed and there is no migration. It uses the **staging** data. About 10 minutes.

## 1. On your phone

1. In Safari on your iPhone open **https://rowingpals.com/go/** and sign in if it asks.
   - [ ] **Your week** is a small title in a header row, with **Coach tools** (coaches only) and **Account** on the right.
   - [ ] **This week** and **Next week** are small chips. Tap each: the week changes.
2. Find a practice you can still answer. Tap **Available**.
   - [ ] The chip gets a blue edge and blue text. It is easy to hit with your thumb.
3. Tap **Can’t**.
   - [ ] A reason box opens with **Cancel** and a filled blue **Save**. Tapping the box does not zoom the page.
   - [ ] Save it: **Can’t** turns red. Put your answer back to what it was.
4. Tap **Account**.
   - [ ] **Leave club** and **Delete account** are red, **Sign out** is not. Don’t tap them.
   - [ ] There is no **New version** row any more.

## 2. On your laptop

1. Open **https://rowingpals.com/go/**.
   - [ ] Text and rows are as small as the coach app’s, in a narrow column in the middle. A faint **/ This week** follows
     the title.
2. Open **https://rowingpals.com/coach/** in another tab.
   - [ ] The two pages look like one product: same letters, greys and buttons.
3. Open a **private window** (File → New Private Window in Safari) at **https://rowingpals.com/go/**.
   - [ ] **Sign in** has one filled blue button. Click through **Create account** and the forgotten-password page: same look.

## 3. Light mode

1. On your iPhone: **Settings → Display & Brightness → Light**, then go back to the page.
   - [ ] Everything is easy to read. Switch back to Dark after.

## Keep or drop

Write **keep** or **drop** beside each. Anything you don’t mention I will keep.

- [ ] The look as a whole.
- [ ] The breadcrumb ("/ This week", "/ @you") on laptops only. On a phone it was cut off and repeated the chips.
- [ ] Typing boxes at 16 px on a phone, a touch bigger than the 15 px text, so the iPhone doesn’t zoom in.
