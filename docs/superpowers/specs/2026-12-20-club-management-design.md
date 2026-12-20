# Club management on the web: payments, races, safety, boats, committee (decision 137)

User, 2026-12-19/20: "make some drafts of all the things you listed to add to the website. I don't want to charge people. I just want to keep
track of who has paid and who has not." Then, of the canvas: "can you build this and make live", with: build all at once, with several agents
checking each other's work; rowers' side on /go now and the iPhone in the next app update; medical notes included; the invite link left out
for now; then a tutorial for first-time users of the most important parts, which can be replayed from settings.

**The design is the canvas** https://claude.ai/artifact/5UaoNKx7VzAZX7L3vTsUz5 and its source
`docs/design/club-management-drafts/drafts.html` (same screens, with a note on each saying how it is used). Read the draft for the screen you
build. Where this spec and the draft differ, this spec wins.

## Rules for every part

- Follow `CLAUDE.md`: dense coach look (`web/src/coach/coach-dense.css` under `.coach-v2`, `web/src/dense-tokens.css`), /go look (`web/src/go.css`),
  no hard-coded colours or sizes outside those files' tokens, tabular figures for every number, UK English, decision 129's words (session,
  outing, erg session; never practice/workout in copy), 24 px minimum hit area on the coach site and 44 px on /go phones, one focus ring.
- **Never take money.** The app records who has paid. No card fields, no bank numbers, no payment provider. "How to pay" is the club's own text.
- Writes go only through new `security definer` database functions, as the rest of the web app does (look at `docs/migrations/2026-12-15-web-phase-3.sql`).
  Reads go through RLS.
- **Hidden until the migration has run**: where a new function or table is missing (`PGRST202`, `42883`, `42P01`, `PGRST205`), the new parts hide
  silently, as Phase 3 did (`coach/boats/boatService.ts` line ~270 shows the check). Production runs the new site before the migration may have run.
- Every new screen keeps working at the coach site's widths (400 to 2000 px) and in dark mode.
- Tests with vitest beside the code (`*.test.ts(x)`), as the rest of `web/` does. `npx tsc -b`, `npx vitest run` and `npm run build` must pass
  (run them in `web/`).
- Words: **fee** (never "charge"), **Paid / Not paid / Says they've paid / Part paid / Waived**, **Still owed / All paid**, **Owed** (column),
  **New fee**, **Who pays**, **Mark paid**, **Confirm**, **Not yet**, **Remind the N**. Races: **Entered / Not entered / Mark entered**,
  **British Rowing no.**, **Entries close**, **Publish travel**, **No seat yet**. Safety: **Swim test, Capsize drill, Emergency contact,
  Medical notes, Not done, Missing, Not needed yet, Water: Green/Amber/Red**. Boats: **Fleet, Crewing, OK, Damage reported, Out of action,
  Fixed, Next used, In a crew for, Report damage**.

## Who may do what

- **Admins** = club_role owner, co_owner or admin. **Coaches** = profiles.is_coach in the club.
- **Payments**: admins only see and change fees. The side bar item shows only to admins. Rowers see and act on only their own fees.
- **Races** (entries, travel): coaches and admins.
- **Safety**: coaches, admins and the **safety officer** (a committee role, below) read safety details; only coaches, admins and the
  safety officer record swim tests and capsize drills and set the water flag. **Medical notes** are written only by the rower and read only by
  coaches and the safety officer (not admins who aren't coaches), never in a CSV, never in a list column.
- **Fleet**: coaches and admins add and edit boats and oars and mark damage fixed or out of action. Any club member reports damage.
- **Committee and documents**: admins edit; every club member reads (that's how rowers find the welfare officer).
- Coaches who don't row are never counted as owing a fee unless added by name, and are never in rowers' counts (decision 129).

## Database (one migration: `docs/migrations/2026-12-20-club-management.sql`)

Idempotent like the others (`if not exists`, `create or replace`), added to `MIGRATIONS` in `scripts/build-production-sql.sh`,
`docs/production/production-setup.sql` rebuilt by that script, and a PGlite test `docs/migrations/tests/club-management.test.mjs` on the
shared `harness.mjs` checking every rule above with made-up people (run as the README says; every line `ok`, ending `All passed.`).
The table and function names below are the contract the other parts build on; the migration's author may add columns but not rename these.

**Fees**
- `fees` (id, club_id, title, kind `'group'|'signup'|'pick'`, amount_pence int null for pick, due_on date, how_to_pay text,
  can_pay_in_parts bool, places int null, signup_by date null, closed_at timestamptz null, race_event_id uuid null → club_events,
  created_by, created_at). Audience: `fee_squads` (fee_id, squad_id): none = whole club; for a race fee, `fee_people` (fee_id, user_id) lists
  exactly the crew including coxes.
- `fee_items` (id, fee_id, name, price_pence, sizes text[], position) for kind pick.
- `fee_members` (fee_id, user_id, status `'owed'|'says_paid'|'part_paid'|'paid'|'waived'|'declined'`, amount_due_pence, amount_paid_pence,
  paid_on date, method text, says_paid_at, says_paid_how text, reminded_at, updated_by, updated_at). For group fees a row per person in the
  audience (and anyone who joins the club/squad later, while the fee isn't closed: a trigger or the save function). For signup fees a row
  appears when the rower taps I want a place (`owed`) or Not this time (`declined`), until places run out. For pick fees a row appears when the
  rower orders, amount_due = the sum of their order.
- `fee_orders` (fee_id, user_id, item_id, size, quantity) for pick fees, changeable by the rower until signup_by (the closing date), then fixed.
- Functions: `save_fee` (create/edit; items fixed once anyone has ordered), `close_fee`, `reopen_fee`, `set_fee_member` (admin: mark paid with
  date/method/amount, part paid, waived, confirm, not yet, undo), `add_fee_people` (admin, by name), `fee_answer` (rower: sign up yes/no),
  `fee_says_paid` (rower, with how), `save_fee_order` (rower), reminders through the existing alert path the app already uses for "Remind"
  (find it from `coach/needs/remind.ts`).

**Races** (a race is `club_events` with kind race; its boats already exist, see `coach/calendar/EventPage.tsx`)
- `club_events` gains entries_close_on date, entry_fee_pence int (per seat), travel_published_at timestamptz.
- `race_entries` (event_id, boat id as the race's boats are stored, category text, entered_at timestamptz null, entered_by).
- `athlete_safety.br_number` (below) is the British Rowing number.
- Travel: `race_vehicles` (id, event_id, kind `'trailer'|'minibus'|'car'`, label, driver_id, seats int, leaves_at time, leaves_from text,
  load_at timestamptz null for the trailer, note), `race_vehicle_boats` (vehicle_id, boat ref) for the trailer, `race_seats` (vehicle_id, user_id),
  `race_drivers` (event_id, user_id, drives `'no'|'car'`, seats int) answered by rowers. Functions: `save_race_entry`, `set_race_entries_meta`,
  `add_race_fee` (makes a race fee from the race's crews), `save_race_vehicle`, `delete_race_vehicle`, `set_race_seat`, `publish_race_travel`,
  `race_driver_answer` (rower).

**Safety**
- `athlete_safety` (user_id pk, emergency_name, emergency_phone, emergency_relation, medical_notes, medical_updated_at, br_number,
  swim_test_on date, capsize_drill_on date, launch_driver bool, car_driver bool). Rower writes their own contact, medical notes, br_number,
  car_driver through `save_my_safety`; coaches/admins/safety officer record tests (`record_safety_test`, many rowers at once) and
  launch_driver. Medical notes readable only as above: expose through a function or a view that blanks them for anyone else.
- `club_safety_rules` (club_id, category `'novice'|'senior'`, needs_swim_test, needs_capsize_drill, needs_contact, needs_br_to_race,
  needs_launch_driver bool) with sensible defaults (everything on, BR number only for seniors).
- `clubs` gains water_flag `'green'|'amber'|'red'` null, water_note text, water_set_at, water_set_by; `set_water_flag`.
- `practices` gains launch_driver_id; `set_launch_driver`.
- `incident_reports` (id, club_id, practice_id null, happened_at, what, reported_by, created_at), readable by the safety officer and admins;
  `report_incident` by any coach or admin from a session page.

**Fleet**
- `fleet_items` (id, club_id, kind `'boat'|'oars'`, name, boat_type text (8+, 4x…, or "8 + 1 spare"), make, crew_weight text,
  condition `'ok'|'attention'|'out'`, condition_note, out_since, position). Link the boats used in crewing to a fleet item (a nullable
  `fleet_item_id` where crewing stores its boat), so an out-of-action boat can't be picked and a crew already in it is flagged.
- `damage_reports` (id, club_id, item_id, reported_by, what, photo_path null in the existing photo storage bucket rules or a new folder with the
  same rules, practice_id null, created_at, resolved_at, resolution `'fixed'|'out'`, resolved_by). Functions `save_fleet_item`,
  `delete_fleet_item`, `report_damage` (any member), `resolve_damage`.

**Committee and documents**
- `club_committee` (id, club_id, title, user_id, shown_to_rowers bool, duty `'welfare'|'safety'|null`, position). The safety officer is the
  person with duty safety. Functions `save_committee_role`, `delete_committee_role`.
- `club_documents` (id, club_id, title, kind `'link'|'text'`, url, body, updated_at, position); `save_club_document`, `delete_club_document`.
- New joiners: members whose `profiles.club_joined_at` is in the last 14 days, with their squad; putting them in a squad uses the existing squad function.

## The parts (what to build, where)

1. **Payments** (`web/src/coach/payments/`, new): the page in the side bar under Club, admins only; Still owed / All paid; the list of fees
   beside the chosen fee (People table with filter chips All / Not paid / Says they've paid / Part paid / Paid / Waived, Confirm and ⋯ menu
   with Not yet, Part paid, Waived, Undo; Mark paid asks date, how, amount); New fee and Edit in the right-hand panel like the Calendar's
   forms (`calendar/v2/FormPanel.tsx`) with "who is notified" above the button; a kit order's Order tab with sizes totals and Copy order;
   Remind; Export CSV (never medical anything). Address `/payments`, `/payments/:feeId`.
2. **Races** (`web/src/coach/races/`, new): side bar item **Races** under Sessions & results; `/races` lists Coming up / Past with crews,
   Entered n of m, Entries close, British Rowing no., Entry fees, Travel; `/races/:eventId` is the race page (move or reuse `EventPage` so it has
   tabs **Who can race · Boats · Entries · Travel**; the old `/calendar/event/:id` address redirects there; This week and the calendar still
   show races and open them). Entries tab and Travel tab as drawn; Add entry fee to Payments (admins only; coaches see the fee status).
3. **Safety** (`web/src/coach/safety/`, new, plus edits inside `coach/rowers/v2/` columns): Rowers table columns British Rowing no., Swim test,
   Capsize drill, Emergency contact, Owes (admins only), filter Missing safety details, Remind, Record a swim test (choose rowers, date, which
   test); rower page Safety tab; water flag control (Club › Safety, shown in This week's header and on outings); launch driver on an outing's
   session page; Report an incident on the session page; Club › Safety section (rules, incidents list).
4. **Fleet and Club** (`web/src/coach/fleet/`, `web/src/coach/club/` new sections): Boats page gets Crewing · Fleet; Fleet table, Add boat or oars,
   damage report panel with Out of action / Fixed; crewing can't pick an out-of-action boat and flags a crew in one. Club page sections
   Committee, Documents, Safety (from part 3's components), New joiners (Pick a squad).
5. **/go** (`web/src/week/` and new `web/src/go/club/` or similar): the To do card at the top of the week (fees owed with I've paid and How to pay,
   sign-ups with I want a place / Not this time, missing emergency contact or British Rowing number, swim test not done with "Ask your novice
   captain"); a fee's page; the kit order page (items, sizes, quantity, total, Order, changeable until it closes); a race's Getting there
   (your seat once published, I can drive and seats) and Before you race (British Rowing no., entry fee); My safety details (contact, medical
   notes with who can see them, British Rowing no., can drive); Report damage (boat, what's wrong, optional photo); Your club card (welfare and
   safety officer, documents); the water flag. 44 px taps.
6. **Needs doing and shared files** (integration, one agent after 1–5): `coach/needs/needsDoing.ts` lines for overdue fees, says-they've-paid to
   confirm, entries closing within 14 days, British Rowing numbers missing in a crew, open damage reports, rowers coming to an outing without a
   needed swim test, outings without a needed launch driver; the side bar (`coach/shell/SideBar.tsx` NAV_ITEMS: Races after Sessions & results,
   Payments under Club before Club, admins only); routes in `coach/shell/CoachShell.tsx`; `pageTitle.ts`; This week's header water flag.
7. **Tutorial**: a first-time tour on the coach site (This week and Needs doing, Rowers, Boats, Races, Payments for admins, Club) and on /go
   (your week, answering, To do, your club), shown once per person, skippable, keyboard and screen-reader friendly, in the house look (look at
   the iPhone's first-run tour, decision 109, for its five-card style). Replayed from settings: coach site Profile page and /go's account page
   get **Show the tour again**. Store "seen" per person (localStorage is fine; it is device-level like the iPhone's).
8. **Docs**: decision 137 in `docs/design/v2-decisions.md`; `CLAUDE.md` Current focus; checklist `docs/testing/club-management.md`
   (a section per part, with the migration step first); the website's Privacy page (`marketing/website/privacy/`) gains a plain line on medical
   notes and emergency contacts (who sees them, that the rower writes and can delete them); don't change the website's look.

## Not in this build

The invite link and its WhatsApp card (the user said not yet). The iPhone screens (next app update, after Apple approves 1.0 (5)). Taking
payments. British Rowing's own entry system (the Entries tab is a checklist beside it).
