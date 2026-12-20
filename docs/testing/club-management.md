# Club management on the web: your checklist

Decision 137. Tick each line as you go. You need three logins on staging: a club **owner or admin** who is also a coach, a
**coach** who isn't an admin, and a **rower** (use different browsers, or private windows). Test locally first so Netlify
credits are spared: in a terminal, `cd web`, then `npm run dev:coach` for the coach site and `npm run dev` for `/go` (both use staging).

Nothing in this build takes money. Wherever it says "pay", the app only records who has paid.

## 1. Before you start

- [ ] Run the migration on staging:
  1. Open <https://supabase.com/dashboard>, pick the **staging** project (not Rowing-Pals-Prod).
  2. In the left bar click **SQL Editor**, then **New query**.
  3. Open `docs/migrations/2026-12-20-club-management.sql` in a text editor, select everything, copy it, and paste it into the query box.
  4. Click **Run**. It finishes without a red error. It's safe to run twice.
- [ ] Check it worked: in the left bar click **Table Editor**. The tables `fees`, `fee_members`, `race_entries`, `race_vehicles`,
      `athlete_safety`, `fleet_items`, `damage_reports`, `club_committee` and `club_documents` are in the list.
- [ ] In **Storage** there is a bucket called **damage**, marked private.
- [ ] Before the migration ran, the coach site showed none of the new parts and nothing broke. (If you want to see this, open the coach
      site on production before running it there.) Production gets the same migration later: it is already in
      `docs/production/production-setup.sql`; run it on Rowing-Pals-Prod in the same way once staging is checked.

- [ ] Deploy the alert texts to staging, so a new fee, Remind, Publish travel and a boat out of action reach the phone:
  1. Open Terminal and go to the project folder: `cd "/Users/piero/Documents/Rowing app/Rowing Pals"`.
  2. Run `supabase functions deploy send-push --project-ref <staging project ref>` (the staging ref is in the staging project's
     **Project Settings** → **General** → **Reference ID**).
  3. It ends with "Deployed Function send-push". Production gets it the same way, with Rowing-Pals-Prod's reference, once staging is checked.

## 2. Side bar and addresses (coach site)

- [ ] As the admin, the side bar reads: This week, Rowers, Boats, Sessions & results, **Races**, then under Club: Announcements,
      **Payments**, Club. Races has a flag icon, Payments a pound sign.
- [ ] As the coach who isn't an admin, **Payments** isn't in the side bar. Typing `/coach/payments` in the address bar opens This week.
- [ ] The browser tab says **Races · Rowing Pals Coach** on `/races`, **Race · …** on a race, **Payments · …** on Payments.
- [ ] Click a race on This week, then **Open**: the race's own page opens under Races, with Races lit in the side bar.
- [ ] Paste an old race address, `/coach/calendar/event/<race id>`: it opens `/coach/races/<race id>`.

- [ ] Sign in to the coach site as an admin who **isn't** a coach (the treasurer). The page says "The coach pages are for your club’s
      coaches" and "As an admin you can still use Payments and Club." Click **Open Payments and Club**: the side bar has only Payments,
      Club, Rower page and your name, and Payments opens.
- [ ] Make a rower who isn't a coach the safety officer (Club › Committee, as someone else). Signed in as them, the coach site offers
      **Open Club and Safety**, which opens Club with its Safety section.
- [ ] As that admin who isn't a coach, try to make **yourself** the safety officer in Club › Committee: it says "Someone else has to
      make you the safety officer."

## 3. Payments (as the admin)

- [ ] Click **Payments**. The page says **Still owed** and **All paid** with a count each, a Squad filter, **Export CSV** and **New fee**.
- [ ] Click **New fee**. The form opens in the panel on the right. Type "Membership 2026/27" in **What for**, `120` in **Amount each**,
      a day last week in **Pay by**. Under **Who pays** pick **Everyone in a group**, tick one squad. The line above the button says how
      many rowers get an alert. Write something in **How to pay**. Click **Add fee**.
- [ ] The fee is in the list with "0 of N" under Paid. Click it: the People table lists everyone in that squad as **Not paid**, and no
      coaches who don't row.
- [ ] On the rower's phone (or `/go`), the fee is in **To do** at the top of the week.
- [ ] On a person's row click **Mark paid**: choose a day, write "Bank transfer", leave the amount, **Save**. The row says **Paid**.
- [ ] On another row click **Mark paid**, type an amount under what they owe, **Save**. The row says **Part paid**.
- [ ] Open the **⋯** on a row: **Not yet**, **Part paid**, **Waived** and **Undo** are there. Click **Waived**, then **⋯** → **Undo**:
      the row is back to Not paid.
- [ ] Click the chips **All / Not paid / Says they've paid / Part paid / Paid / Waived**: each shows only those people. Search by a name.
- [ ] Click **Remind the N**. Each person still owing gets an alert on their phone.
- [ ] Click **Edit**, change the amount, **Save changes**. Only people who haven't paid anything owe the new amount. **Who pays** can't be changed.
- [ ] **New fee** → **Only those who sign up**: set **Places** to 2 and **Sign up by** next week, **Add fee**. Nobody owes it until they
      sign up. "Not this time" names show under the table once rowers answer.
- [ ] **New fee** → **What each person picks**: add two items with prices and sizes (e.g. "XS, S, M, L"), an **Order by** day, **Add fee**.
      After a rower orders, the fee has an **Order** tab: each item by size with totals. Click **Copy order** and paste it into a note:
      it is a table. Edit the fee: the items say **Items and prices are fixed once someone has ordered.**
- [ ] Click **Export CSV**. The file lists every fee and person with status, amounts in pounds, days and how they paid. Nothing medical is in it.
- [ ] Narrow the window below 1200 px: the fee shows under the list; below 900 px it opens over the page with a way back.

## 4. Races (as the coach)

- [ ] Click **Races**. **Coming up** and **Past** switch the list. Columns: Race, Date, Place, Crews, Entered, Entries close,
      British Rowing no., Entry fees, Travel. Only what still needs doing is in colour.
- [ ] Click a race. Its tabs are **Who can race · Boats · Entries · Travel**.
- [ ] **Boats**: crew a boat as before. The address keeps you on the race (`/races/<id>?tab=boats…`), and **‹** goes back to the race's boats.
- [ ] **Entries**: every crew is listed with Category, British Rowing no., Entry and Fee. Type a category, click **Mark entered**: the crew
      says Entered. The **⋯** has **Mark not entered**.
- [ ] Set **Entries close** and **Fee per seat** in the side panel; they stay after reloading the page.
- [ ] A crew with a rower who has no British Rowing number says so, with a **Remind** line that opens WhatsApp with the names.
- [ ] As the admin, click **Add entry fee to Payments**, choose **Tell them now**, **Add fee**. In Payments the fee lists exactly the crews,
      coxes included. Crew one more rower, go back to Entries: it offers to add the new rower.
- [ ] As the coach who isn't an admin, the entry fee's status shows, with no button to add it.
- [ ] **Travel**: click **Add trailer**, pick a tow driver, a loading time and the boats; **Save**. Click **Add minibus**, set a driver and
      seats. Everyone crewed is under **No seat yet**.
- [ ] Use **Move to…** on a name to put them in the minibus. Drag another name onto a car. Drag one back to **No seat yet**. A full car
      says **It's full.**
- [ ] Click **Publish travel**: it asks first and says who is told. After **Publish travel** in that box, passengers and drivers get an alert, and the
      button says **Publish again**.
- [ ] On a race in the Calendar, **Edit** shows **Entries close** and **Fee per seat** too.

## 5. Safety (as the coach)

- [ ] **Rowers**: **Columns** offers British Rowing no., Swim test, Capsize drill, Emergency contact, and Owes (admins only). Turn them on.
      Empty ones say **Not done**, **Missing** or **Not needed yet**.
- [ ] Click the **Missing safety details** chip: only rowers missing something show; the address has `?missing=safety`. Click × to clear it.
- [ ] Under the table, **Remind the N** opens WhatsApp asking for the missing details.
- [ ] Click **Record a swim test…**: find a squad, **Tick all shown**, choose **Swim test**, today's day, **Save**. The column shows the month.
      A future day is refused.
- [ ] **Export CSV** from Rowers: it has the British Rowing number, test days and Added / Missing for the contact, and never the contact's
      name or number or any medical notes.
- [ ] Open a rower: a **Safety** tab shows Before going on the water, Before racing, Emergency contact with a phone link, Medical notes
      ("Only coaches and the safety officer see this") and Can drive with a **Launch** switch. As the admin it also shows **Owes**.
- [ ] As an admin who isn't a coach (and isn't the safety officer), the rower's medical notes don't show.
- [ ] **Club › Safety**: set the water flag to **Amber** with a note, **Set the flag**. This week's header shows **Water: Amber · your
      note** at once; so does an outing's page and `/go`. Set **None**: it goes everywhere.
- [ ] In **What rowers need**, turn off Capsize drill for Novices. Reload: it stays off.
- [ ] Open an outing coming up (its own page). The safety bar shows the flag and **Launch driver**: pick someone who can drive a launch.
- [ ] On any session page click **Report an incident**, fill in **When** and **What happened**, **Save**. It is listed in Club › Safety,
      with **Read** to open the text.

## 6. Boats › Fleet and the Club page (as the coach)

- [ ] **Boats** has **Crewing · Fleet**. Click **Fleet**, then **Add boat or oars**: add an 8+ called "Wensum", and a set of oars.
- [ ] The table shows Boat, Type, Make, Crew weight, Condition and Next used. The **Type** and **Needs attention** filters work.
- [ ] Crew a boat on an outing: **Which boat** lists the club's boats, its own type first. Pick Wensum and **Save**. The Fleet's
      Next used now shows that outing.
- [ ] As the rower on `/go`, **Report damage** to Wensum with a photo (section 8). In Fleet, Wensum says **Damage reported**; click it:
      who reported it and when, the photo and **In a crew for**.
- [ ] Click **Out of action**. Wensum can't be picked when crewing any more, and the crew already in it is flagged on its boat tile, the
      outing's page and the crewing page. The creators of outings that use it get an alert.
- [ ] Click **Fixed**: it is **OK** again and can be picked.
- [ ] **Club**: the index lists Committee, Documents, Safety and New joiners.
- [ ] **Committee** → **Add a role**: "Welfare officer", pick a person, tick **Shown to rowers**, **Duty: Welfare officer**, **Save**. Add a
      "Safety officer" with **Duty: Safety officer**. Log in as that person (if they're a rower): they can now record tests and set the flag.
- [ ] **Documents** → **Add a document**: a **Link** starting https:// and a **Text** one. Both show to the rower on `/go` (section 8).
- [ ] **New joiners** lists anyone who joined in the last 14 days. Click **Pick a squad** and choose one: they're in it. Pick it again: out.
- [ ] As the coach who isn't an admin, Committee and Documents can be read but not changed.

## 7. Needs doing on This week (as the admin)

Each line has a round mark, one button and a ✓. A ✓ takes it off for every coach until what it says changes.

- [ ] A fee past its **Pay by** day: "**Membership 2026/27** · N people haven't paid · was due …" with **Remind the N**. Click it: they get
      an alert and the screen reader hears "Reminded N people."
- [ ] A rower taps **I've paid** on `/go`: "N say they've paid · check and confirm" with **Check payments**, which opens the fee showing
      only them. **Confirm** them; the line goes.
- [ ] A race whose entries close within 14 days with crews not entered: "Entries close … · W8+ not entered yet" with **Open entries**.
- [ ] A crew with rowers missing a British Rowing number: "2 rowers in the W8+ have no British Rowing number" with **See who**.
- [ ] An open damage report: "**Wensum (8+)** · Damage reported by … · what's wrong · crewed for …" with **Open report**.
- [ ] An outing coming up with rowers coming who have no swim test: "**UT2 paddle** · 2 rowers coming have no swim test", and the day and
      time, with **See who** (opens Who's coming). Click the line to see the names. The outing's card on the week says "2 with no swim test".
- [ ] An outing with no launch driver: "No launch driver yet" with **Pick a driver**; its card says "No launch driver".
- [ ] Tick a line with ✓: it moves to **Show done**, and **Undo** brings it back. Change what it is about (e.g. another rower says they've
      paid): the line comes back by itself.
- [ ] As the coach who isn't an admin, the two fee lines don't show; the others do.

## 8. The rower on /go

- [ ] The week has **To do** at the top: the fee owed with **I've paid** and **How to pay**. Click **I've paid**, say how, send: it
      thanks you, and the coach sees **Says they've paid**.
- [ ] A sign-up shows "Sign up by … · N places left" with **I want a place** and **Not this time**. When the places run out, I want a place
      is turned off.
- [ ] With no emergency contact, **Add an emergency contact** is in To do. A senior crewed for a race with no number sees
      **British Rowing no. · you need it to race**. A novice with no swim test sees **Swim test · Ask your novice captain**.
- [ ] Click a fee: `/go/fee/<id>` shows To pay, Paid so far, Left to pay, Due and the club's How to pay.
- [ ] Open the kit order: pick a size and quantity for each item, **Order**; the total adds up. Change it, **Save order**. Set everything to
      0: **Remove my order**. After the order closes (or once it's paid), it shows read-only.
- [ ] Open a race (**Getting there and before you race** under it): "You're in the W8+"; **Getting there** says "Travel isn't out yet" until
      the coach publishes, then your car or minibus, leaving place and time and who you travel with. **I can drive**: choose Car and seats.
- [ ] **Before you race** shows your British Rowing number (or Add) and the entry fee with **I've paid**.
- [ ] Account → **My safety details** (`/go/safety`): add an emergency contact, medical notes, your British Rowing number in lower case
      (it saves in capitals) and the can-drive tick. **Save**. Empty the medical notes and save: they are deleted. Swim test and capsize
      drill show but can't be changed.
- [ ] **Report damage** (`/go/report-damage`): pick a boat, say what's wrong, add a photo from the camera roll, then click **Report damage**.
- [ ] The **Your club** card at the foot of the week shows the welfare and safety officers, Documents, and Report damage. **Your club**
      (`/go/club`) opens link documents in a new tab and text ones in place.
- [ ] The water flag shows above To do when one is up.
- [ ] On a phone every button is easy to tap (44 px), and the page works in dark mode.

## 9. The website's Privacy page

- [ ] Open `marketing/website/privacy/index.html` in a browser: the new paragraph on emergency contacts and medical notes sits with the
      other kinds of information, in the page's usual look. It says coaches and the safety officer can see them, and that you write,
      change and delete them yourself. (It goes live with the next website upload.)

## 10. The first-time tour (coach site and /go)

The tour shows once per person on each browser. To see it again as if new, use a private window, or the **Show the tour again**
buttons below.

- [ ] Coach site, as the admin, in a private window: sign in. About a second after This week appears, the page dims except round
      **Needs doing**, and a card says **1 of 6 · This week and Needs doing** with **Skip** and **Next**.
- [ ] Click **Next**. The Rowers page opens behind the card, and the lit part is **Rowers** in the side bar. **Next** again: Boats,
      then Races, then **Payments**, then **Your club**, each page opening behind its card and its side bar item lit. **Back** goes
      to the card before.
- [ ] The last card says **Done** (no Skip). Click it: the tour closes on This week. Reload the page: it doesn't show again.
- [ ] As the coach who isn't an admin (another private window): the tour has **5** cards, with no Payments.
- [ ] Keyboard: start it again (Profile → **Show the tour again**). Press **Tab**: focus stays on the card's buttons, going round them.
      Press **Escape**: the tour closes, and focus is back in the side bar on This week.
- [ ] Screen reader (on a Mac, VoiceOver: Cmd F5): each card is read as "1 of 6, This week and Needs doing", then its words. While the
      tour is up, the page behind can't be reached. Turn VoiceOver off with Cmd F5.
- [ ] Profile has **Help · Show the tour again**. Click it: This week opens with the first card. It shows every time you click it.
- [ ] Make the window narrow (under 1024 px, the icon side bar): the cards sit beside the icons and nothing runs off the window.
      Dark and light mode both look right.
- [ ] /go, as the rower, in a private window: sign in. Once your week shows, a card says **1 of 4 · Your week** pointing at This week /
      Next week. **Next**: **Say if you can come**, lit round a session's Available / Can't (or the first day when nothing is
      planned). **Next**: **To do** (lit round your To do card when you have one, in the middle of the screen when you don't).
      **Next**: **Your club**, then **Done**. Reload: it doesn't show again.
- [ ] On a phone the buttons are easy to tap (44 px) and the card fits the screen.
- [ ] /go → **Account** → **Show the tour again**: back on your week, the tour starts again.
- [ ] Before the migration has run (production, or `npm run dev` against a database without it), /go's tour has just 2 cards (Your
      week, Say if you can come), and the coach site's has no Payments card.

## Added beyond the drafts

- Payments: an **Add people** link under the People table; a "Not this time: names" line on sign-ups; a **Close fee** button in Edit;
  "Choose a fee…" when none is open on a wide window.
- Races: the race page's button says **Delete race** (the one delete button from decision 136), not "Cancel race".
- Safety: the rower page keeps its Overview, Training, Tests and Notes tabs and adds Safety (no separate Attendance tab); a single rower
  with a test day can have it cleared with **Clear the day**.
- Needs doing: an outing's safety jobs also show on its card on the week; a safety line opens to the names of who is missing what.
- /go: an open kit order you haven't ordered from shows in To do with "Choose what you want"; Report damage is also on the Your club card;
  a **Your club** page at `/go/club`; a senior with no swim test sees "Ask your captain"; a race with a per-seat fee but no fee yet says
  "Not asked for yet"; empty safety fields say **Add**.
- The tour (not in the drafts): each coach card opens its page behind it, as the iPhone's tour changes tab; the last card of each tour
  says where to see it again (Profile, Account); Show the tour again sits under a **Help** heading on Profile.

## Fixed while testing on staging (20 Dec 2026)

Already checked on staging; listed so you know they changed.

- [ ] Payments: a fee with items (a kit order) loads. Before the fix the whole Payments page said "Couldn't load payments" once any fee
      existed (two links between items and fees made the database refuse to choose).
- [ ] New fee: the line above Add fee says "· you're on it too" when you row in the group the fee covers (you owe it, without an alert).
- [ ] A closed fee says "It's closed: nobody new is added" under its table, not "until you close it".
- [ ] The ⋯ menu on a row says **Waive** (the status stays Waived).
- [ ] Dialogs (Mark paid, Add people, and the Club page's squad, member, invite, document, committee and club test dialogs): Cancel sits at
      the right of the title again, not under it. This had been broken since 15 Dec.
- [ ] Sign in on rowingpals.com after an outage: the pages no longer let the browser keep database answers, so a fixed problem can't
      stay stuck in someone's browser.
- [ ] **Delete fee** (needs `docs/migrations/2026-12-20-delete-fee.sql` run first): Payments › a fee › Edit shows a red **Delete fee** while
      nobody has paid, Part paid or said they've paid (Waived doesn't count). It asks first, then the fee is gone from Payments and from
      the rowers' To do. A fee with any payment shows "Someone has paid it, so it can only be closed." instead.
- [ ] **Boats › Outings** lists every outing on the Calendar in the next two weeks, also those with no boats planned yet ("No boats yet.
      Open the outing to add them."), in time order. Clicking one opens its Boats tab. "No outings coming up" only shows when there are none.
