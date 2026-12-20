// Tests docs/migrations/2026-12-20-club-management.sql (decision 137) on an in-memory Postgres. How to run it: README.md beside this file.
import { read, CLUB, COACH, COACH2, JACK, TOM, SAM, SENIORS, NOVICES, OTHER_COACH, OWNER, as, at, call, day, db, eq, finish, one, refused,
  saveWater, sql, test, uid } from "./harness.mjs";

const MIGRATION = read("docs/migrations/2026-12-20-club-management.sql");
await db.exec(MIGRATION);
await db.exec(MIGRATION);

// MARK: - Made-up people and helpers

// An admin who neither coaches nor rows (the treasurer), and a newcomer who joins later.
const TREASURER = uid(8), NEWBIE = uid(9), COX = uid(10);
await db.exec("select set_config('rp.club_change', 'on', false)");
for (const [id, name, club, role, coach, rower] of [
  [TREASURER, "Jo Treasurer", CLUB, "admin", false, false], [NEWBIE, "Nia Owen", null, "member", false, true],
  [COX, "Ola Cox", CLUB, "member", false, true],
]) {
  await sql("insert into auth.users (id, email) values ($1, $2)", [id, `${id}@example.test`]);
  await sql(`insert into profiles (id, display_name, club_id, club_role, is_coach, is_rower, gender) values ($1,$2,$3,$4,$5,$6,'M')
             on conflict (id) do update set display_name = $2, club_id = $3, club_role = $4, is_coach = $5, is_rower = $6`,
    [id, name, club, role, coach, rower]);
}
await db.exec("select set_config('rp.club_change', 'off', false)");

const ADMIN_ONLY = /admins/;
const DENIED = /permission denied|row-level security/;
const ROWERS = [COACH, JACK, TOM, SAM, COX].sort();

const saveFee = (o = {}, who = TREASURER) =>
  call(who, "save_fee($1,$2,$3,$4,$5::date,$6,$7,$8,$9::date,$10::uuid[],$11::jsonb,$12)",
    [o.id ?? null, o.title ?? "Membership 2026/27", o.kind ?? "group", o.amount === undefined ? 12000 : o.amount, o.due ?? day(10),
      o.how ?? "Bank transfer, reference your name + SUBS", o.parts ?? false, o.places ?? null, o.signupBy ?? null, o.squads ?? [],
      JSON.stringify(o.items ?? []), o.alert ?? false]);
const members = async (fee) => sql("select user_id, status, amount_due_pence due, amount_paid_pence paid from fee_members where fee_id = $1 order by user_id", [fee]);
const memberOf = (fee, user) => one("select status, amount_due_pence due, amount_paid_pence paid, paid_on, method, reminded_at from fee_members where fee_id = $1 and user_id = $2", [fee, user]);
const ids = (rows) => rows.map((r) => r.user_id).sort();
const setMember = (fee, user, action, amount = null, who = TREASURER) =>
  call(who, "set_fee_member($1, $2, $3, $4, $5::date, $6)", [fee, user, action, amount, day(-1), "Bank transfer"]);
const KIT = [{ name: "All-in-one (AIO)", price_pence: 4800, sizes: ["S", "M", "L"] }, { name: "Club hoodie", price_pence: 3200, sizes: [] }];
const items = (fee) => sql("select id, name, price_pence from fee_items where fee_id = $1 order by position", [fee]);
const order = (user, fee, lines) => call(user, "save_fee_order($1, $2::jsonb)", [fee, JSON.stringify(lines)]);
const alertsFor = async (kind) => (await sql("select recipient_id from notifications where kind = $1 order by recipient_id", [kind])).map((r) => r.recipient_id);

/** A race with one crewed boat: JACK, TOM and COX (seat 0), on a water session of the race. */
async function race(o = {}) {
  const e = uid(300 + Math.floor(Math.random() * 1000));
  await sql("insert into club_events (id, club_id, kind, name, first_day, last_day, entry_fee_pence) values ($1,$2,'race','Head of the Cam',$3,$3,$4)",
    [e, CLUB, day(o.days ?? 30), o.fee === undefined ? 1200 : o.fee]);
  const ws = await saveWater(null, "Head of the Cam", at(o.days ?? 30), at(o.days ?? 30, 12), { event: e });
  const boat = (await one("insert into session_boats (session_id, name, boat_type) values ($1, 'W4+', '4+') returning id", [ws])).id;
  await sql("insert into session_boat_seats (boat_id, seat, user_id) values ($1, 0, $2), ($1, 1, $3), ($1, 2, $4)", [boat, COX, JACK, TOM]);
  return { e, ws, boat };
}
const outing = async (days = 3) =>
  (await one("insert into practices (club_id, starts_at, ends_at, title, created_by) values ($1, $2, $3, 'Water', $4) returning id",
    [CLUB, at(days), at(days, 8), COACH])).id;

// MARK: - Fees: who sees them

await test("a group fee for the whole club is owed by its rowers, not a coach or admin who doesn't row", async () => {
  const f = await saveFee();
  eq(ids(await members(f)), ROWERS);
  eq((await members(f)).every((m) => m.status === "owed" && m.due === 12000), true, "everyone owes £120");
});
await test("a fee for a squad is owed only by its rowers", async () => {
  const f = await saveFee({ squads: [SENIORS] });
  eq(ids(await members(f)), [JACK]);
  eq((await one("select audience from fees where id = $1", [f])).audience, "squads");
});
await test("only admins make and change fees", async () => {
  await refused(ADMIN_ONLY, () => saveFee({}, COACH));
  await refused(ADMIN_ONLY, () => saveFee({}, JACK));
  const f = await saveFee({}, OWNER);
  await refused(ADMIN_ONLY, () => call(COACH, "close_fee($1)", [f]));
  await refused(ADMIN_ONLY, () => setMember(f, JACK, "paid", null, JACK));
  await refused(ADMIN_ONLY, () => call(OTHER_COACH, "remind_fee($1, null)", [f]));
});
await test("a rower sees only their own fee row; admins see everyone's; a coach sees no club fee", async () => {
  const f = await saveFee();
  eq(ids(await as(JACK, "select user_id from fee_members where fee_id = $1", [f])), [JACK]);
  eq((await as(TOM, "select user_id from fee_members where user_id = $1", [JACK])).length, 0, "Tom reading Jack's");
  eq(ids(await as(TREASURER, "select user_id from fee_members where fee_id = $1", [f])), ROWERS);
  eq((await as(COACH2, "select id from fees")).length, 0, "a coach who doesn't row sees no fee");
  eq((await as(COACH2, "select 1 from fee_members")).length, 0, "nor anyone's row");
  eq((await as(JACK, "select id from fees")).length, 1, "a rower sees the fee itself");
  eq((await as(OTHER_COACH, "select id from fees")).length, 0, "another club sees nothing");
});
await test("nobody writes fee tables directly", async () => {
  const f = await saveFee();
  await refused(DENIED, () => as(JACK, "update fee_members set status = 'paid' where user_id = $1", [JACK]));
  await refused(DENIED, () => as(TREASURER, "insert into fees (club_id, title, kind, amount_pence) values ($1, 'x', 'group', 1)", [CLUB]));
  await refused(DENIED, () => as(TREASURER, "delete from fee_members where fee_id = $1", [f]));
  await refused(DENIED, () => as(TREASURER, "truncate fee_members"));
});

// MARK: - Fees: later joiners and people by name

await test("someone who joins the club later owes an open club fee, not a closed one", async () => {
  const open = await saveFee();
  const closed = await saveFee({ title: "Old fee" });
  await call(TREASURER, "close_fee($1)", [closed]);
  await sql("select club_set_membership($1, $2, 'member')", [NEWBIE, CLUB]);
  eq((await memberOf(open, NEWBIE)).status, "owed");
  eq(await memberOf(closed, NEWBIE), undefined, "closed fee");
  await call(TREASURER, "reopen_fee($1)", [closed]);
  eq((await memberOf(closed, NEWBIE)).status, "owed", "after reopening");
});
await test("someone put in a squad later owes its open fees", async () => {
  const f = await saveFee({ squads: [NOVICES] });
  eq(ids(await members(f)), [TOM]);
  await sql("insert into squad_members (squad_id, user_id) values ($1, $2)", [NOVICES, SAM]);
  eq(ids(await members(f)), [SAM, TOM].sort());
  // set_squad_members rewrites the squad: nobody is added twice or loses their row.
  await call(COACH, "set_squad_members($1, $2::uuid[])", [NOVICES, [SAM, TOM]]);
  eq(ids(await members(f)), [SAM, TOM].sort());
});
await test("a coach who doesn't row owes only when added by name", async () => {
  const f = await saveFee();
  eq(await memberOf(f, COACH2), undefined);
  eq(await call(TREASURER, "add_fee_people($1, $2::uuid[])", [f, [COACH2, OTHER_COACH]]), 1, "only club members are added");
  eq((await memberOf(f, COACH2)).status, "owed");
  eq(await memberOf(f, OTHER_COACH), undefined);
});
await test("a new amount changes what those who haven't paid owe", async () => {
  const f = await saveFee();
  await setMember(f, JACK, "paid");
  await saveFee({ id: f, amount: 15000 });
  eq((await memberOf(f, TOM)).due, 15000);
  eq((await memberOf(f, JACK)).due, 12000, "already paid");
  await refused(/kind can't change/, () => saveFee({ id: f, kind: "signup" }));
});
await test("narrowing a fee's squads drops only those who owe and haven't paid", async () => {
  const f = await saveFee({ squads: [SENIORS, NOVICES] });
  await setMember(f, TOM, "paid");
  await saveFee({ id: f, squads: [SENIORS] });
  eq(ids(await members(f)), [JACK, TOM].sort());
});

// MARK: - Fees: the treasurer's buttons and the rower's I've paid

await test("I've paid shows as Says they've paid until it's confirmed", async () => {
  const f = await saveFee();
  await call(JACK, "fee_says_paid($1, 'Cash to Jo')", [f]);
  eq((await memberOf(f, JACK)).status, "says_paid");
  await setMember(f, JACK, "confirm");
  const m = await memberOf(f, JACK);
  eq([m.status, m.paid], ["paid", 12000]);
  await refused(/already settled/, () => call(JACK, "fee_says_paid($1, null)", [f]));
});
await test("Not yet puts it back; Part paid, Mark paid, Waived and Undo", async () => {
  const f = await saveFee({ parts: true });
  await call(TOM, "fee_says_paid($1, null)", [f]);
  await setMember(f, TOM, "not_yet");
  eq((await memberOf(f, TOM)).status, "owed");
  await setMember(f, TOM, "part_paid", 6000);
  eq([(await memberOf(f, TOM)).status, (await memberOf(f, TOM)).paid], ["part_paid", 6000]);
  await refused(/less than they owe/, () => setMember(f, TOM, "part_paid", 12000));
  await setMember(f, TOM, "paid");
  eq((await memberOf(f, TOM)).status, "paid");
  await setMember(f, TOM, "undo");
  eq([(await memberOf(f, TOM)).status, (await memberOf(f, TOM)).paid], ["owed", 0]);
  await setMember(f, SAM, "waived");
  eq((await memberOf(f, SAM)).status, "waived");
  await refused(/haven't said/, () => setMember(f, SAM, "confirm"));
});
await test("a rower can't say they've paid someone else's fee, or one they don't owe", async () => {
  const f = await saveFee({ squads: [SENIORS] });
  await refused(/don't owe/, () => call(TOM, "fee_says_paid($1, null)", [f]));
  eq((await memberOf(f, JACK)).status, "owed");
});
await test("Remind alerts only those who haven't paid", async () => {
  const f = await saveFee();
  await setMember(f, JACK, "paid");
  await call(TOM, "fee_says_paid($1, null)", [f]);
  eq(await call(TREASURER, "remind_fee($1, null)", [f]), 3);
  eq(await alertsFor("fee_reminder"), [COACH, SAM, COX].sort());
  eq((await memberOf(f, JACK)).reminded_at, null, "paid");
  eq((await memberOf(f, SAM)).reminded_at !== null, true, "reminded");
});
await test("a new fee can tell everyone it's for", async () => {
  await saveFee({ squads: [SENIORS, NOVICES], alert: true });
  eq(await alertsFor("fee_new"), [JACK, TOM].sort());
});

// MARK: - Fees: sign-ups

await test("a sign-up's rows appear as rowers answer, until the places run out", async () => {
  const f = await saveFee({ kind: "signup", title: "Training camp", amount: 18500, places: 2, signupBy: day(10) });
  eq(await members(f), []);
  await call(JACK, "fee_answer($1, true)", [f]);
  await call(TOM, "fee_answer($1, false)", [f]);
  await call(SAM, "fee_answer($1, true)", [f]);
  await refused(/places have gone/, () => call(COX, "fee_answer($1, true)", [f]));
  eq((await memberOf(f, TOM)).status, "declined");
  eq(await as(JACK, "select * from fee_places_taken($1::uuid[])", [[f]]), [{ fee_id: f, taken: 2 }]);
  await call(SAM, "fee_answer($1, false)", [f]);
  await call(COX, "fee_answer($1, true)", [f]);
  eq((await memberOf(f, COX)).due, 18500);
});
await test("a sign-up closes on its day, and only its squads can answer", async () => {
  const late = await saveFee({ kind: "signup", amount: 1000, signupBy: day(-1) });
  await refused(/closed/, () => call(JACK, "fee_answer($1, true)", [late]));
  const seniors = await saveFee({ kind: "signup", amount: 1000, squads: [SENIORS] });
  await refused(/isn't for you/, () => call(TOM, "fee_answer($1, true)", [seniors]));
  eq((await as(TOM, "select id from fees where id = $1", [seniors])).length, 0, "Tom doesn't see it");
});

// MARK: - Fees: kit orders

await test("a kit order owes what each rower picks, and Order adds the sizes up", async () => {
  const f = await saveFee({ kind: "pick", title: "Kit order", amount: null, signupBy: day(5), items: KIT });
  const [aio, hoodie] = await items(f);
  eq(await order(JACK, f, [{ item_id: aio.id, size: "M", quantity: 1 }, { item_id: hoodie.id, quantity: 2 }]), 4800 + 6400);
  eq((await memberOf(f, JACK)).due, 11200);
  await refused(/Choose a size/, () => order(TOM, f, [{ item_id: aio.id, size: "XXL", quantity: 1 }]));
  eq(await as(JACK, "select size, quantity from fee_orders where user_id = $1 order by size", [JACK]), [{ size: "", quantity: 2 }, { size: "M", quantity: 1 }]);
  eq((await as(TOM, "select 1 from fee_orders")).length, 0, "Tom can't see Jack's order");
  eq((await as(TREASURER, "select 1 from fee_orders")).length, 2, "the treasurer sees every order");
});
await test("a rower can change their kit order only before it closes", async () => {
  const f = await saveFee({ kind: "pick", amount: null, signupBy: day(5), items: KIT });
  const [aio] = await items(f);
  await order(JACK, f, [{ item_id: aio.id, size: "M", quantity: 1 }]);
  eq(await order(JACK, f, [{ item_id: aio.id, size: "L", quantity: 2 }]), 9600, "changed before it closes");
  await sql("update fees set signup_by = $2 where id = $1", [f, day(-1)]);
  await refused(/order has closed/, () => order(JACK, f, [{ item_id: aio.id, size: "S", quantity: 1 }]));
  await sql("update fees set signup_by = $2 where id = $1", [f, day(5)]);
  await call(TREASURER, "close_fee($1)", [f]);
  await refused(/order has closed/, () => order(JACK, f, [{ item_id: aio.id, size: "S", quantity: 1 }]));
  eq((await memberOf(f, JACK)).due, 9600, "the order stands");
});
await test("a paid order can't change, and an empty one takes the rower off", async () => {
  const f = await saveFee({ kind: "pick", amount: null, signupBy: day(5), items: KIT });
  const [aio] = await items(f);
  await order(JACK, f, [{ item_id: aio.id, size: "M", quantity: 1 }]);
  await order(TOM, f, [{ item_id: aio.id, size: "M", quantity: 1 }]);
  await order(TOM, f, []);
  eq(await memberOf(f, TOM), undefined);
  await setMember(f, JACK, "paid");
  await refused(/paid for your order/, () => order(JACK, f, []));
});
await test("items and prices are fixed once someone has ordered", async () => {
  const f = await saveFee({ kind: "pick", amount: null, signupBy: day(5), items: KIT });
  const [aio, hoodie] = await items(f);
  const withIds = [{ ...KIT[0], id: aio.id }, { ...KIT[1], id: hoodie.id }];
  await saveFee({ id: f, kind: "pick", amount: null, signupBy: day(5), items: [withIds[0], { ...withIds[1], price_pence: 3000 }] });
  eq((await items(f))[1].price_pence, 3000, "changed before anyone ordered");
  await order(JACK, f, [{ item_id: aio.id, size: "M", quantity: 1 }]);
  await refused(/fixed once someone has ordered/, () =>
    saveFee({ id: f, kind: "pick", amount: null, signupBy: day(5), items: [{ ...withIds[0], price_pence: 1 }, { ...withIds[1], price_pence: 3000 }] }));
  await saveFee({ id: f, title: "Kit order · Autumn", kind: "pick", amount: null, signupBy: day(6),
    items: [withIds[0], { ...withIds[1], price_pence: 3000 }] });
  eq((await one("select title from fees where id = $1", [f])).title, "Kit order · Autumn", "the rest still changes");
});

// MARK: - Races

await test("coaches and admins keep the entries; rowers can't", async () => {
  const { e, boat } = await race();
  await call(COACH, "save_race_entry($1, 'Senior · IM3', true)", [boat]);
  eq((await one("select category, entered_at is not null entered from race_entries where boat_id = $1", [boat])), { category: "Senior · IM3", entered: true });
  await call(TREASURER, "set_race_entries_meta($1, $2::date, 1500)", [e, day(20)]);
  eq((await one("select entry_fee_pence from club_events where id = $1", [e])).entry_fee_pence, 1500);
  await refused(/coaches and admins/, () => call(JACK, "save_race_entry($1, null, true)", [boat]));
  await refused(/coaches and admins/, () => call(OTHER_COACH, "set_race_entries_meta($1, null, null)", [e]));
  eq((await as(JACK, "select 1 from race_entries")).length, 0, "a rower reads no entries");
  await call(COACH, "save_race_entry($1, 'Senior · IM3', false)", [boat]);
  eq((await one("select entered_at from race_entries where boat_id = $1", [boat])).entered_at, null, "Not entered again");
});
await test("Add entry fee to Payments makes a fee for exactly the crew, cox included; admins only", async () => {
  const { e, boat } = await race();
  await refused(ADMIN_ONLY, () => call(COACH, "add_race_fee($1, null, null, null, false)", [e]));
  const f = await call(TREASURER, "add_race_fee($1, null, null, null, true)", [e]);
  eq(ids(await members(f)), [JACK, TOM, COX].sort());
  eq((await members(f))[0].due, 1200);
  eq((await alertsFor("fee_new")).length, 3);
  // Crewed later: added on the next go, nobody twice.
  await sql("insert into session_boat_seats (boat_id, seat, user_id) values ($1, 3, $2)", [boat, SAM]);
  eq(await call(TREASURER, "add_race_fee($1, null, null, null, false)", [e]), f);
  eq(ids(await members(f)), [JACK, TOM, SAM, COX].sort());
  // Coaches see the race fee's status; rowers only their own.
  eq((await as(COACH, "select 1 from fee_members where fee_id = $1", [f])).length, 4);
  eq(ids(await as(TOM, "select user_id from fee_members where fee_id = $1", [f])), [TOM]);
});
await test("a race fee follows the fee per seat: unpaid rows and anyone crewed later owe the new amount", async () => {
  const { e, boat } = await race();
  const f = await call(TREASURER, "add_race_fee($1, null, null, null, false)", [e]);
  await setMember(f, JACK, "paid", 1200);
  await call(COACH, "set_race_entries_meta($1, null, 1500)", [e]);
  eq((await one("select amount_pence from fees where id = $1", [f])).amount_pence, 1500);
  eq((await memberOf(f, TOM)).due, 1500, "hadn't paid");
  eq((await memberOf(f, JACK)).due, 1200, "had paid: kept");
  await sql("insert into session_boat_seats (boat_id, seat, user_id) values ($1, 3, $2)", [boat, SAM]);
  await call(TREASURER, "add_race_fee($1, null, null, null, false)", [e]);
  eq((await memberOf(f, SAM)).due, 1500, "crewed later");
});
await test("a race fee needs the fee per seat", async () => {
  const { e } = await race({ fee: null });
  await refused(/fee per seat/, () => call(TREASURER, "add_race_fee($1, null, null, null, false)", [e]));
});
await test("travel: seats fill up, a driver isn't a passenger, and rowers see only their own vehicle once published", async () => {
  const { e, boat } = await race();
  const vehicle = (o) => call(COACH, "save_race_vehicle($1,$2,$3,$4,$5,$6,$7::time,$8,$9::timestamptz,$10,$11::uuid[],$12::uuid[])",
    [o.id ?? null, e, o.kind ?? "car", o.label ?? "Ann's car", o.driver ?? null, o.seats ?? 3, "06:15", "Uni Village", null, null, o.boats ?? [], []]);
  const car = await vehicle({ driver: SAM, seats: 3 });
  const trailer = await vehicle({ kind: "trailer", label: "Trailer", driver: COACH, seats: 0, boats: [boat] });
  eq((await one("select count(*)::int n from race_vehicle_boats where vehicle_id = $1", [trailer])).n, 1);
  await call(COACH, "set_race_seat($1, $2, $3)", [e, JACK, car]);
  await call(COACH, "set_race_seat($1, $2, $3)", [e, TOM, car]);
  await refused(/full/, () => call(COACH, "set_race_seat($1, $2, $3)", [e, COX, car]));
  await refused(/driving/, () => call(COACH, "set_race_seat($1, $2, $3)", [e, SAM, car]));
  await refused(/coaches and admins/, () => call(JACK, "set_race_seat($1, $2, $3)", [e, JACK, null]));
  eq((await as(JACK, "select 1 from race_vehicles")).length, 0, "nothing before Publish travel");
  eq(await call(COACH, "publish_race_travel($1)", [e]), 3);
  eq(await alertsFor("race_travel"), [JACK, TOM, SAM].sort());
  eq((await as(JACK, "select id from race_vehicles")).map((r) => r.id), [car], "Jack sees his car");
  eq((await as(JACK, "select user_id from race_seats order by user_id")).length, 2, "and who is in it");
  eq((await as(COX, "select 1 from race_vehicles")).length, 0, "No seat yet sees none");
  await call(COACH, "delete_race_vehicle($1)", [car]);
  eq((await one("select count(*)::int n from race_seats where event_id = $1", [e])).n, 0);
});
await test("a rower says whether they can drive; only coaches see everyone's answers", async () => {
  const { e } = await race();
  await call(JACK, "race_driver_answer($1, 'car', 4)", [e]);
  await call(TOM, "race_driver_answer($1, 'no', null)", [e]);
  await refused(/seats/, () => call(SAM, "race_driver_answer($1, 'car', null)", [e]));
  await refused(/isn't for you/, () => call(OTHER_COACH, "race_driver_answer($1, 'no', null)", [e]));
  eq((await as(TOM, "select user_id from race_drivers")).map((r) => r.user_id), [TOM]);
  eq((await as(COACH, "select user_id from race_drivers")).length, 2);
});

// MARK: - Safety

const makeSafetyOfficer = (user = SAM) =>
  call(TREASURER, "save_committee_role(null, 'Safety officer', $1, true, 'safety', null)", [user]);
// One rower's page asks for medical notes; a list never does.
const details = (who, users = null, medical = true) => as(who, "select * from safety_details($1::uuid[], $2)", [users, medical]);
const JACKS = { emergency_name: "Mum", emergency_phone: "07700 900123", emergency_relation: "Mother", medical_notes: "Asthma: inhaler in kit bag",
  br_number: "abc123", car_driver: true };

await test("a rower writes their own details, and can clear them", async () => {
  await call(JACK, "save_my_safety($1::jsonb)", [JSON.stringify(JACKS)]);
  const [d] = await details(JACK, [JACK]);
  eq([d.emergency_name, d.medical_notes, d.br_number, d.car_driver], ["Mum", "Asthma: inhaler in kit bag", "ABC123", true]);
  await call(JACK, "save_my_safety($1::jsonb)", [JSON.stringify({ br_number: "B1" })]);
  eq((await details(JACK, [JACK]))[0].medical_notes, "Asthma: inhaler in kit bag", "only the keys given change");
  await call(JACK, "save_my_safety($1::jsonb)", [JSON.stringify({ medical_notes: "" })]);
  const after = (await details(JACK, [JACK]))[0];
  eq([after.medical_notes, after.medical_updated_at], [null, null]);
});
await test("a rower can't read another rower's safety details or medical notes", async () => {
  await call(JACK, "save_my_safety($1::jsonb)", [JSON.stringify(JACKS)]);
  eq(await details(TOM, [JACK]), [], "through the function");
  eq((await details(TOM)).map((d) => d.user_id), [TOM], "a rower's club list is themselves");
  eq(await as(TOM, "select user_id from athlete_safety where user_id = $1", [JACK]), [], "through the table");
  await refused(DENIED, () => as(TOM, "select medical_notes from athlete_safety"));
  await refused(DENIED, () => as(JACK, "select medical_notes from athlete_safety"));
  await refused(DENIED, () => as(JACK, "update athlete_safety set medical_notes = 'x'"));
});
await test("coaches read medical notes; an admin who isn't a coach reads the contact but not medical notes", async () => {
  await call(JACK, "save_my_safety($1::jsonb)", [JSON.stringify(JACKS)]);
  const coach = (await details(COACH, [JACK]))[0];
  eq([coach.emergency_phone, coach.medical_notes], ["07700 900123", "Asthma: inhaler in kit bag"]);
  const admin = (await details(TREASURER, [JACK]))[0];
  eq([admin.emergency_phone, admin.medical_notes, admin.medical_updated_at], ["07700 900123", null, null]);
  eq((await details(OWNER, [JACK]))[0].medical_notes, null, "the owner, who doesn't coach");
  eq(await details(OTHER_COACH, [JACK]), [], "another club's coach");
  eq((await details(COACH)).length >= 6, true, "a coach's list is the club");
});
await test("a list never carries medical notes, even for a coach", async () => {
  await call(JACK, "save_my_safety($1::jsonb)", [JSON.stringify(JACKS)]);
  const list = await as(COACH, "select user_id, medical_notes from safety_details(null)");
  eq(list.some((d) => d.user_id === JACK), true);
  eq(list.every((d) => d.medical_notes === null), true, "the club list");
  eq((await as(COACH, "select medical_notes from safety_details($1::uuid[])", [[JACK]]))[0].medical_notes, null, "not asked for");
  eq((await as(JACK, "select medical_notes from safety_details($1::uuid[])", [[JACK]]))[0].medical_notes, "Asthma: inhaler in kit bag", "a rower's own");
});
await test("the safety officer reads medical notes, and stops when the role goes", async () => {
  await call(JACK, "save_my_safety($1::jsonb)", [JSON.stringify(JACKS)]);
  eq(await details(SAM, [JACK]), [], "before");
  const role = await makeSafetyOfficer();
  eq((await details(SAM, [JACK]))[0].medical_notes, "Asthma: inhaler in kit bag");
  eq((await as(SAM, "select emergency_name from athlete_safety where user_id = $1", [JACK]))[0].emergency_name, "Mum");
  await call(TREASURER, "delete_committee_role($1)", [role]);
  eq(await details(SAM, [JACK]), [], "after");
});
await test("an admin who isn't a coach can't make themselves the safety officer, so can't reach medical notes", async () => {
  await call(JACK, "save_my_safety($1::jsonb)", [JSON.stringify(JACKS)]);
  await refused(/Someone else/, () => call(TREASURER, "save_committee_role(null, 'Safety officer', $1, true, 'safety', null)", [TREASURER]));
  const role = await call(TREASURER, "save_committee_role(null, 'Safety officer', null, true, 'safety', null)", []);
  await refused(/Someone else/, () => call(TREASURER, "save_committee_role($1, 'Safety officer', $2, true, 'safety', null)", [role, TREASURER]));
  eq((await details(TREASURER, [JACK]))[0].medical_notes, null);
  await call(OWNER, "save_committee_role($1, 'Safety officer', $2, true, 'safety', null)", [role, TREASURER]);
  eq((await details(TREASURER, [JACK]))[0].medical_notes, "Asthma: inhaler in kit bag", "made by someone else");
  await call(TREASURER, "delete_committee_role($1)", [role]);
});
await test("coaches, admins and the safety officer record tests for many rowers; rowers can't", async () => {
  eq(await call(COACH, "record_safety_test($1::uuid[], 'swim', $2::date)", [[JACK, TOM, OTHER_COACH], day(-2)]), 2);
  eq((await details(COACH, [JACK, TOM])).map((d) => d.swim_test_on !== null), [true, true]);
  await call(TREASURER, "record_safety_test($1::uuid[], 'capsize', $2::date)", [[JACK], day(-1)]);
  await makeSafetyOfficer();
  await call(SAM, "record_safety_test($1::uuid[], 'capsize', null)", [[JACK]]);
  eq((await details(COACH, [JACK]))[0].capsize_drill_on, null);
  await refused(/coaches, admins and safety officer/, () => call(JACK, "record_safety_test($1::uuid[], 'swim', $2::date)", [[JACK], day(-1)]));
  await refused(/coaches, admins and safety officer/, () => call(JACK, "set_safety_launch_driver($1, true)", [JACK]));
  await call(COACH, "set_safety_launch_driver($1, true)", [TOM]);
  eq((await details(COACH, [TOM]))[0].launch_driver, true);
});
await test("the water flag: set by the safety officer, coaches and admins, read by everyone", async () => {
  await makeSafetyOfficer();
  await call(SAM, "set_water_flag('amber', 'crews of 8 and 4 only')", []);
  eq(await as(TOM, "select water_flag, water_note from clubs where id = $1", [CLUB]), [{ water_flag: "amber", water_note: "crews of 8 and 4 only" }]);
  await refused(/water flag/, () => call(TOM, "set_water_flag('red', null)", []));
  await call(COACH, "set_water_flag(null, 'ignored')", []);
  eq(await one("select water_flag, water_note from clubs where id = $1", [CLUB]), { water_flag: null, water_note: null });
});
await test("safety rules have sensible defaults, a new club gets them, and rowers can't change them", async () => {
  eq(await as(JACK, "select category, needs_swim_test, needs_br_to_race from club_safety_rules order by category"),
    [{ category: "novice", needs_swim_test: true, needs_br_to_race: false }, { category: "senior", needs_swim_test: true, needs_br_to_race: true }]);
  const club = (await one("insert into clubs (name) values ('Newly Made BC') returning id")).id;
  eq((await one("select count(*)::int n from club_safety_rules where club_id = $1", [club])).n, 2);
  await call(COACH, "save_safety_rules('novice', true, false, true, false, true)", []);
  eq((await one("select needs_capsize_drill from club_safety_rules where club_id = $1 and category = 'novice'", [CLUB])).needs_capsize_drill, false);
  await refused(/coaches, admins and safety officer/, () => call(JACK, "save_safety_rules('novice', false, false, false, false, false)", []));
});
await test("launch driver: picked by a coach for an outing in the club", async () => {
  const p = await outing();
  await call(COACH, "set_launch_driver($1, $2)", [p, TOM]);
  eq((await one("select launch_driver_id from practices where id = $1", [p])).launch_driver_id, TOM);
  await refused(/aren't in your club/, () => call(COACH, "set_launch_driver($1, $2)", [p, OTHER_COACH]));
  await refused(/launch driver/, () => call(JACK, "set_launch_driver($1, null)", [p]));
});
await test("incidents: reported by coaches; read by the safety officer and admins, not other coaches or rowers", async () => {
  const p = await outing(-1);
  await makeSafetyOfficer();
  const r = await call(COACH, "report_incident($1, $2::timestamptz, 'Capsize at the bridge; all safe')", [p, at(-1)]);
  eq((await as(SAM, "select id from incident_reports")).map((x) => x.id), [r], "the safety officer");
  eq((await as(TREASURER, "select id from incident_reports")).length, 1, "an admin");
  eq((await as(COACH, "select id from incident_reports")).length, 1, "who reported it");
  eq((await as(COACH2, "select id from incident_reports")).length, 0, "another coach");
  eq((await as(JACK, "select id from incident_reports")).length, 0, "a rower");
  await refused(/report incidents/, () => call(JACK, "report_incident(null, now(), 'x')", []));
});

// MARK: - Fleet

const saveItem = (o = {}, who = COACH) => call(who, "save_fleet_item($1,$2,$3,$4,$5,$6,$7,$8,$9)",
  [o.id ?? null, o.kind ?? "boat", o.name ?? "Wensum", o.type ?? "8+", "Hughes", "75–85 kg", o.condition ?? "ok", null, null]);

await test("coaches and admins keep the fleet; every member sees it; rowers can't change it", async () => {
  const w = await saveItem();
  await saveItem({ kind: "oars", name: "Sweep oars · blue", type: "8 + 1 spare" }, TREASURER);
  eq((await as(JACK, "select name from fleet_items order by position")).map((r) => r.name), ["Wensum", "Sweep oars · blue"]);
  eq((await as(OTHER_COACH, "select 1 from fleet_items")).length, 0);
  await refused(/coaches and admins/, () => saveItem({ id: w, name: "Mine" }, JACK));
  await refused(DENIED, () => as(JACK, "update fleet_items set condition = 'out'"));
  await refused(/coaches and admins/, () => call(JACK, "delete_fleet_item($1)", [w]));
});
await test("a member reports damage but can't edit the fleet; a coach marks it Out of action, then Fixed", async () => {
  const w = await saveItem();
  const ws = await saveWater(null, "UT2 paddle", at(2), at(2, 8), { by: COACH });
  const boat = (await one("insert into session_boats (session_id, name, boat_type) values ($1, 'Senior 8', '8+') returning id", [ws])).id;
  await call(COACH, "set_boat_fleet_item($1, $2)", [boat, w]);
  const r = await call(JACK, "report_damage($1, 'Bow rigger loose', $2, null)", [w, `${JACK}/rigger.jpg`]);
  eq((await one("select condition from fleet_items where id = $1", [w])).condition, "attention");
  eq((await as(JACK, "select id from damage_reports")).map((x) => x.id), [r], "the reporter sees their report");
  eq((await as(TOM, "select id from damage_reports")).length, 0, "another rower doesn't");
  await refused(/coaches and admins/, () => call(JACK, "resolve_damage($1, 'fixed')", [r]));
  await refused(/isn't yours/, () => call(TOM, "report_damage($1, 'x', $2, null)", [w, `${JACK}/rigger.jpg`]));
  eq((await as(COACH, "select * from fleet_item_uses(null)")).map((u) => u.boat_id), [boat], "In a crew for");
  await call(COACH2, "resolve_damage($1, 'out')", [r]);
  eq((await one("select condition from fleet_items where id = $1", [w])).condition, "out");
  eq(await alertsFor("boat_out"), [COACH], "the coach of the session it's crewed for");
  // The crew already in it stays linked, so it can be flagged; no other crew can be put in it.
  eq((await as(COACH, "select boat_id from fleet_item_uses($1::uuid[])", [[w]])).map((u) => u.boat_id), [boat]);
  const other = (await one("insert into session_boats (session_id, name, boat_type) values ($1, 'Second 8', '8+') returning id", [ws])).id;
  await refused(/out of action/, () => call(COACH, "set_boat_fleet_item($1, $2)", [other, w]));
  await call(COACH, "resolve_damage($1, 'fixed')", [r]);
  eq((await one("select condition from fleet_items where id = $1", [w])).condition, "ok");
});
await test("an out-of-action boat can't be crewed, from a saved crew either", async () => {
  const w = await saveItem({ condition: "out" });
  const ws = await saveWater(null, "Water", at(2), at(2, 8));
  await refused(/out of action/, () => sql("insert into session_boats (session_id, name, boat_type, fleet_item_id) values ($1, 'A', '8+', $2)", [ws, w]));
  const saved = (await one("insert into saved_boats (club_id, name, boat_type) values ($1, 'Saved', '8+') returning id", [CLUB])).id;
  await refused(/out of action/, () => call(COACH, "set_saved_boat_fleet_item($1, $2)", [saved, w]));
  await sql("update saved_boats set fleet_item_id = $2 where id = $1", [saved, w]);
  const b = await call(COACH, "add_saved_boat($1, $2)", [saved, ws]);
  eq((await one("select fleet_item_id from session_boats where id = $1", [b])).fleet_item_id, null);
  const ok = await saveItem({ name: "Yare" });
  await call(COACH, "set_saved_boat_fleet_item($1, $2)", [saved, ok]);
  const b2 = await call(COACH, "add_saved_boat($1, $2)", [saved, await saveWater(null, "Water 2", at(3), at(3, 8))]);
  eq((await one("select fleet_item_id from session_boats where id = $1", [b2])).fleet_item_id, ok, "a saved crew brings its boat");
});
await test("damage photos: uploaded to your own folder, seen by you and, once reported, the club's coaches", async () => {
  const w = await saveItem();
  const path = `${JACK}/rigger.jpg`;
  await as(JACK, "insert into storage.objects (bucket_id, name) values ('damage', $1)", [path]);
  await refused(DENIED, () => as(TOM, "insert into storage.objects (bucket_id, name) values ('damage', $1)", [path]));
  eq((await as(COACH, "select 1 from storage.objects where bucket_id = 'damage'")).length, 0, "not before the report");
  await call(JACK, "report_damage($1, 'Bow rigger loose', $2, null)", [w, path]);
  eq((await as(JACK, "select 1 from storage.objects where bucket_id = 'damage'")).length, 1, "the reporter");
  eq((await as(COACH, "select 1 from storage.objects where bucket_id = 'damage'")).length, 1, "a coach");
  eq((await as(TOM, "select 1 from storage.objects where bucket_id = 'damage'")).length, 0, "another rower");
  eq((await as(OTHER_COACH, "select 1 from storage.objects where bucket_id = 'damage'")).length, 0, "another club");
});

// MARK: - Committee and documents

await test("admins keep the committee; rowers see the roles shown to them, coaches every role", async () => {
  await call(TREASURER, "save_committee_role(null, 'Welfare officer', $1, true, 'welfare', null)", [TOM]);
  await call(TREASURER, "save_committee_role(null, 'Treasurer', $1, false, null, null)", [TREASURER]);
  await refused(ADMIN_ONLY, () => call(COACH, "save_committee_role(null, 'President', $1, true, null, null)", [COACH]));
  await refused(/aren't in your club/, () => call(TREASURER, "save_committee_role(null, 'President', $1, true, null, null)", [OTHER_COACH]));
  eq((await as(JACK, "select title from club_committee")).map((r) => r.title), ["Welfare officer"]);
  eq((await as(COACH, "select title from club_committee")).length, 2);
  eq((await as(OTHER_COACH, "select title from club_committee")).length, 0);
});
await test("admins keep documents; every member reads them", async () => {
  const d = await call(TREASURER, "save_club_document(null, 'Safeguarding policy', 'link', 'https://example.test/policy', null, null)", []);
  await call(TREASURER, "save_club_document(null, 'How to pay the club', 'text', null, 'Bank transfer, reference SUBS', null)", []);
  await refused(/https/, () => call(TREASURER, "save_club_document(null, 'Bad', 'link', 'javascript:alert(1)', null, null)", []));
  await refused(ADMIN_ONLY, () => call(COACH, "save_club_document(null, 'x', 'text', null, 'x', null)", []));
  eq((await as(JACK, "select title from club_documents order by position")).map((r) => r.title), ["Safeguarding policy", "How to pay the club"]);
  eq((await as(OTHER_COACH, "select 1 from club_documents")).length, 0);
  await refused(ADMIN_ONLY, () => call(JACK, "delete_club_document($1)", [d]));
  await call(TREASURER, "delete_club_document($1)", [d]);
});

// MARK: - Nothing else changed

await test("no new link between two tables that were already there (keeps the app's lookups working)", async () => {
  // A second link between two existing tables makes PostgREST's embeds (`profiles → clubs(name)`) ambiguous (PGRST201) and
  // broke signing in for everyone on 20 Dec 2026. So a column this file adds to an existing table may only link to a new table.
  const created = new Set([...MIGRATION.matchAll(/create table if not exists (\w+)/gi)].map((m) => m[1]));
  const added = [...MIGRATION.matchAll(/alter table (\w+) add column if not exists (\w+)[^;]*?references (\w+)/gi)]
    .filter((m) => !created.has(m[1]) && !created.has(m[3]))
    .map((m) => `${m[1]}.${m[2]} → ${m[3]}`);
  eq(added, []);
  // And on the database itself: neither link survives a second run over an older setup.
  eq(await sql("select conname from pg_constraint where conname in ('clubs_water_set_by_fkey', 'practices_launch_driver_id_fkey')"), []);
});

await test("nobody signed out calls the new functions", async () => {
  await refused(/permission denied/, async () => {
    await db.exec("set role anon");
    await sql("select save_my_safety('{}'::jsonb)");
  });
  await refused(/permission denied/, () => as(JACK, "select sync_member_fees($1)", [JACK]));
  await refused(/permission denied/, () => as(JACK, "select alert_fee($1, '{}', 'fee_new')", [uid(1)]));
});

finish();
