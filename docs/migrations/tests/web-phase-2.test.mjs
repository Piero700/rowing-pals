// Tests docs/migrations/2026-12-15-web-phase-2.sql, 2026-12-15-attendance-and-crews.sql and 2026-12-15-boat-changed.sql on an in-memory Postgres holding the whole production setup. It never
// touches a real database. How to run it: README.md beside this file.
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const { PGlite } = await import(pathToFileURL(createRequire(process.cwd() + "/").resolve("@electric-sql/pglite")).href);
const read = (path) => readFileSync(fileURLToPath(new URL(`../../../${path}`, import.meta.url)), "utf8");
const MIGRATION = read("docs/migrations/2026-12-15-web-phase-2.sql");
const CREWS = read("docs/migrations/2026-12-15-attendance-and-crews.sql");
const CHANGED = read("docs/migrations/2026-12-15-boat-changed.sql");

// MARK: - A database like Supabase's

const db = new PGlite();
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth; create schema storage; create schema cron; create schema extensions;
  grant usage on schema public, auth, storage to anon, authenticated, service_role;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb default '{}',
    email_confirmed_at timestamptz, created_at timestamptz default now());
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create function auth.role() returns text language sql stable as $$ select current_setting('role') $$;
  create function auth.jwt() returns jsonb language sql stable as $$ select '{}'::jsonb $$;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid, metadata jsonb);
  alter table storage.objects enable row level security;
  create function storage.foldername(n text) returns text[] language sql as $$ select string_to_array(n, '/') $$;
  create function storage.filename(n text) returns text language sql as $$ select n $$;
  create table cron.job (jobid bigserial, jobname text);
  create function cron.schedule(a text, b text, c text) returns bigint language sql as $$ select 1::bigint $$;
  create function cron.unschedule(a bigint) returns boolean language sql as $$ select true $$;
  create function cron.unschedule(a text) returns boolean language sql as $$ select true $$;
  create publication supabase_realtime;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;`);
await db.exec(read("docs/production/production-setup.sql").replace(/create extension if not exists [^;]+;/g, ""));

// MARK: - Helpers

const uid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const CLUB = uid(900);
const COACH = uid(1), COACH2 = uid(2), JACK = uid(3), TOM = uid(4), SAM = uid(5), OTHER_COACH = uid(6), OWNER = uid(7);
const SENIORS = uid(801), NOVICES = uid(802);

const sql = async (text, params = []) => (await db.query(text, params)).rows;
const one = async (text, params) => (await sql(text, params))[0];
/** Runs as a signed-in person, with the database's own read rules on. */
async function as(user, text, params = []) {
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [user]);
  await db.exec("set role authenticated");
  const rows = await sql(text, params);
  await db.exec("reset role");
  return rows;
}
const call = async (user, text, params) => Object.values((await as(user, `select ${text} as r`, params))[0])[0];
/** Checks that it's refused, with the right words, and undoes what it started. */
const refused = async (pattern, run) => {
  await db.exec("savepoint refused");
  let message = null;
  try {
    await run();
  } catch (e) {
    message = e.message;
  }
  await db.exec("rollback to refused");
  if (message === null) throw new Error(`should have been refused with ${pattern}`);
  if (!pattern.test(message)) throw new Error(`refused with the wrong message: ${message}`);
};
const eq = (got, want, what = "") => {
  const [g, w] = [JSON.stringify(got), JSON.stringify(want)];
  if (g !== w) throw new Error(`${what} got ${g}, wanted ${w}`);
};
const at = (days, hour = 6) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  d.setUTCHours(hour, 0, 0, 0);
  return d.toISOString();
};
const day = (days) => at(days).slice(0, 10);
const alerts = async (kind) => (await one("select count(*)::int n from notifications where $1::text is null or kind = $1", [kind ?? null])).n;
const practice = (id) => one("select * from practices where id = $1", [id]);
const water = (id) => one("select * from water_sessions where id = $1", [id]);
const practiceOf = async (workout) => (await one("select practice_id p from coach_workouts where id = $1", [workout])).p;
/** As the iPhone saves a water session. */
const saveWater = (id, title, start, end, extra = {}) =>
  call(extra.by ?? COACH, "save_water_session($1, $2, $3::timestamptz, $4::timestamptz, $5, $6, $7, $8)",
    [id, title, start, end, extra.meet ?? null, null, extra.practice ?? null, extra.event ?? null]);
const saveErg = (id, o) =>
  call(COACH, "save_erg_session($1,$2,$3::date,$4::time,$5,$6,$7,$8::jsonb,$9,$10::uuid[],$11::uuid[],$12,$13,$14,$15,$16)",
    [id, o.title ?? "Erg", o.date ?? day(5), o.time === undefined ? "07:00" : o.time, null, "UT2", o.test ?? null, "[]", o.audience ?? "club",
      o.squads ?? [], o.rowers ?? [], o.ask ?? true, o.minutes ?? null, "Gym", true, "Europe/London"]);
const saveOuting = (id, o) =>
  call(COACH, "save_outing($1,$2,$3,$4,$5,$6,$7::timestamptz,$8::timestamptz,$9::uuid[],$10::date,$11,$12)",
    [id, o.rest ?? false, o.title ?? "Outing", "Boathouse", "Dock", "Steady", o.start, o.end, o.squads ?? [], o.until ?? null, true, "Europe/London"]);
const respond = (user, p, answer) => call(user, "respond_practice($1, $2, $3)", [p, answer, null]);

let failed = 0;
async function test(name, run) {
  await db.exec("begin");
  try {
    await run();
    console.log(`ok    ${name}`);
  } catch (e) {
    failed += 1;
    console.log(`FAIL  ${name}\n      ${e.message}`);
  }
  await db.exec("rollback");
  await db.exec("reset role");
}

// MARK: - A club, and what was there before the migration

await db.exec("select set_config('rp.club_change', 'on', false)");
await sql("insert into clubs (id, name) values ($1, 'Test BC'), ($2, 'Other BC')", [CLUB, uid(901)]);
for (const [id, name, club, role, coach, rower] of [
  [COACH, "Coach", CLUB, "member", true, true], [COACH2, "Coach Two", CLUB, "member", true, false],
  [JACK, "Jack", CLUB, "member", false, true], [TOM, "Tom", CLUB, "member", false, true], [SAM, "Sam", CLUB, "member", false, true],
  [OTHER_COACH, "Elsewhere", uid(901), "member", true, false], [OWNER, "Owner", CLUB, "owner", false, false],
]) {
  await sql("insert into auth.users (id, email) values ($1, $2)", [id, `${id}@example.test`]);
  await sql(`insert into profiles (id, display_name, club_id, club_role, is_coach, is_rower, gender) values ($1,$2,$3,$4,$5,$6,'M')
             on conflict (id) do update set display_name = $2, club_id = $3, club_role = $4, is_coach = $5, is_rower = $6, gender = 'M'`,
    [id, name, club, role, coach, rower]);
}
await db.exec("select set_config('rp.club_change', 'off', false)");
await sql("insert into squads (id, club_id, name) values ($1, $3, 'Seniors'), ($2, $3, 'Novices')", [SENIORS, NOVICES, CLUB]);
await sql("insert into squad_members (squad_id, user_id) values ($1, $2), ($3, $4)", [SENIORS, JACK, NOVICES, TOM]);

const old = { future: uid(101), past: uid(102), twin: uid(103), cancelled: uid(104), erg: uid(105) };
const cancelledPractice = uid(201), ergPractice = uid(202), waterPractice = uid(203);
await sql(`insert into practices (id, club_id, title, starts_at, ends_at, cancelled)
           values ($1,$4,'Water',$5,$6,true), ($2,$4,'Erg',$7,$8,false), ($3,$4,'Water',$9,$10,false)`,
  [cancelledPractice, ergPractice, waterPractice, CLUB, at(3), at(3, 8), at(4), at(4, 8), at(6), at(6, 8)]);
const insertWater = (id, title, start, end, p = null) =>
  sql("insert into water_sessions (id, club_id, title, starts_at, ends_at, practice_id, created_by) values ($1,$2,$3,$4,$5,$6,$7)",
    [id, CLUB, title, start, end, p, COACH]);
await insertWater(old.future, "T".repeat(80), at(2), at(2, 8));
await insertWater(old.twin, "Second crew", at(2), at(2, 8));
await insertWater(old.past, "Last week", at(-7), at(-7, 8));
await insertWater(old.cancelled, "Called off", at(3), at(3, 8), cancelledPractice);
await insertWater(old.erg, "Same time as an erg", at(4), at(4, 8));

const before = await alerts();
await db.exec(MIGRATION);
const firstRun = await sql("select id from practices order by id");
await db.exec(MIGRATION);
await db.exec(CREWS);
await db.exec(CREWS);

// MARK: - Conversion

await test("running the file twice makes nothing new", async () => eq(await sql("select id from practices order by id"), firstRun));
await test("converting alerts nobody and sets no reminder", async () => {
  eq(await alerts(), before);
  const pr = await practice((await water(old.future)).practice_id);
  eq([pr.remind, pr.activity, pr.title.length, [old.future, old.twin].includes(pr.made_by_water)], [false, "water", 80, true]);
});
await test("two water sessions at one time share one outing", async () =>
  eq((await water(old.twin)).practice_id, (await water(old.future)).practice_id));
await test("past sessions and ones of a cancelled practice are left alone", async () =>
  eq([(await water(old.past)).practice_id, (await water(old.cancelled)).practice_id], [null, cancelledPractice]));
await test("a water session never joins an erg practice", async () => {
  const joined = (await water(old.erg)).practice_id;
  if (joined === ergPractice || joined === null) throw new Error("joined the erg, or has no outing");
});
await test("practices already called Water and Erg are marked", async () =>
  eq([(await practice(waterPractice)).activity, (await practice(ergPractice)).activity], ["water", "erg"]));

// MARK: - Water sessions, as the iPhone saves them

await test("a new water session makes one outing and alerts nobody", async () => {
  const n = (await one("select count(*)::int n from practices")).n;
  const id = await saveWater(null, "T".repeat(80), at(10), at(10, 8), { meet: "Dock" });
  const pr = await practice((await water(id)).practice_id);
  eq([pr.title.length, pr.place, pr.remind, pr.activity], [80, "Dock", true, "water"]);
  eq((await one("select count(*)::int n from practices")).n, n + 1);
  eq(await alerts(), before);
});
await test("an older app, with no end, still saves and keeps the length", async () => {
  const id = await saveWater(null, "Outing", at(10), at(10, 9));
  await call(COACH, "save_water_session($1, 'Outing', $2::timestamptz, null, null, null, null)", [id, at(10, 7)]);
  const ws = await water(id);
  eq([ws.ends_at.toISOString(), (await practice(ws.practice_id)).ends_at.toISOString()], [at(10, 10), at(10, 10)]);
});
await test("moving a water session moves its outing and says so; renaming it is silent", async () => {
  const id = await saveWater(null, "Outing", at(10), at(10, 8));
  const p = (await water(id)).practice_id;
  await saveWater(id, "Seat racing", at(10), at(10, 8));
  eq([(await practice(p)).title, await alerts("practice_changed")], ["Seat racing", 0]);
  await saveWater(id, "Seat racing", at(11), at(11, 8));
  eq([(await water(id)).practice_id, (await practice(p)).starts_at.toISOString(), await alerts("practice_changed")], [p, at(11), 3]);
});
await test("a practice the coach made is never rewritten by its boats", async () => {
  const id = await saveWater(null, "Boats", at(6), at(6, 8));
  eq((await water(id)).practice_id, waterPractice);
  await saveWater(id, "Other name", at(6, 7), at(6, 9));
  const pr = await practice(waterPractice);
  eq([pr.title, pr.starts_at.toISOString(), (await water(id)).practice_id], ["Water", at(6), waterPractice]);
});
await test("moving the practice moves its boats", async () => {
  const id = await saveWater(null, "Boats", at(6), at(6, 8));
  await call(COACH, "update_practice($1, false, 'Water', null, $2::timestamptz, $3::timestamptz, '{}', true, 'Europe/London')",
    [waterPractice, at(6, 9), at(6, 11)]);
  const ws = await water(id);
  eq([ws.starts_at.toISOString(), ws.ends_at.toISOString()], [at(6, 9), at(6, 11)]);
});
await test("a session planned from a cancelled practice gets no new outing", async () => {
  const n = (await one("select count(*)::int n from practices")).n;
  await saveWater(old.cancelled, "Renamed", at(3), at(3, 8));
  eq([(await one("select count(*)::int n from practices")).n, (await water(old.cancelled)).practice_id], [n, cancelledPractice]);
});
await test("a past session gets no outing", async () => {
  await saveWater(old.past, "Renamed", at(-7), at(-7, 8));
  eq((await water(old.past)).practice_id, null);
});
await test("deleting a water session takes its outing, silently if nobody answered", async () => {
  const id = await saveWater(null, "Outing", at(10), at(10, 8));
  const p = (await water(id)).practice_id;
  await call(COACH, "delete_water_session($1)", [id]);
  eq([(await practice(p)) === undefined, await alerts("practice_cancelled")], [true, 0]);
});
await test("deleting one somebody answered cancels it and tells them", async () => {
  const id = await saveWater(null, "Outing", at(10), at(10, 8));
  const p = (await water(id)).practice_id;
  await respond(JACK, p, "going");
  await call(COACH, "delete_water_session($1)", [id]);
  eq([(await practice(p)).cancelled, await alerts("practice_cancelled")], [true, 3]);
});
await test("deleting the second boat session leaves the first one's outing; a coach's practice stays too", async () => {
  const first = await saveWater(null, "A", at(10), at(10, 8));
  const second = await saveWater(null, "B", at(10), at(10, 8));
  const p = (await water(first)).practice_id;
  eq((await water(second)).practice_id, p);
  await call(COACH, "delete_water_session($1)", [second]);
  eq((await practice(p)).cancelled, false);
  const boats = await saveWater(null, "C", at(6), at(6, 8));
  await call(COACH, "delete_water_session($1)", [boats]);
  eq((await practice(waterPractice)).cancelled, false);
});
await test("with two boat sessions at one time, moving one leaves the other and the outing where they were", async () => {
  const first = await saveWater(null, "A", at(10), at(10, 8));
  const second = await saveWater(null, "B", at(10), at(10, 8));
  const p = (await water(first)).practice_id;
  await saveWater(first, "A", at(10), at(10, 9));
  eq((await water(second)).ends_at.toISOString(), at(10, 8), "a longer A");
  await saveWater(first, "A", at(10, 12), at(10, 14));
  const [a, b] = [await water(first), await water(second)];
  eq([b.starts_at.toISOString(), b.practice_id, (await practice(p)).starts_at.toISOString()], [at(10), p, at(10)]);
  eq([a.practice_id === p, (await practice(a.practice_id)).starts_at.toISOString()], [false, at(10, 12)]);
  await saveWater(second, "B", at(11), at(11, 8));
  eq((await practice(p)).starts_at.toISOString(), at(11), "the outing is B's now");
});
await test("deleting the session that made a shared outing hands it on, and the last one takes it", async () => {
  const first = await saveWater(null, "A", at(10), at(10, 8));
  const second = await saveWater(null, "B", at(10), at(10, 8));
  const p = (await water(first)).practice_id;
  await call(COACH, "delete_water_session($1)", [first]);
  eq((await practice(p)).made_by_water, second);
  await call(COACH, "delete_water_session($1)", [second]);
  eq((await practice(p)) === undefined, true);
});
await test("a coach's note on an outing survives its water session being deleted, with no alert", async () => {
  const id = await saveWater(null, "Outing", at(10), at(10, 8));
  const p = (await water(id)).practice_id;
  await call(COACH, "save_session_note($1, 'Bring the spare rigger', null)", [p]);
  await call(COACH, "delete_water_session($1)", [id]);
  eq([(await practice(p)).cancelled, (await sql("select * from session_notes where practice_id = $1", [p])).length, await alerts("practice_cancelled")], [true, 1, 0]);
});
await test("an outing with a register stays when its water session goes", async () => {
  const id = await saveWater(null, "Outing", at(10), at(10, 8));
  const p = (await water(id)).practice_id;
  await sql("insert into attendance_marks (practice_id, user_id, mark) values ($1, $2, 'present')", [p, JACK]);
  await call(COACH, "delete_water_session($1)", [id]);
  eq((await practice(p)).cancelled, false);
});
await test("cancelling an outing removes its boats", async () => {
  const id = await saveWater(null, "Outing", at(10), at(10, 8));
  const p = (await water(id)).practice_id;
  await call(COACH, "cancel_practice($1, false)", [p]);
  eq([(await water(id)) === undefined, (await practice(p)).cancelled], [true, true]);
});
await test("race boats stay with their race and make no outing", async () => {
  const races = (await one(`select confrelid::regclass::text t from pg_constraint where conrelid = 'water_sessions'::regclass
                            and contype = 'f' and pg_get_constraintdef(oid) like '%(event_id)%'`)).t;
  // Whatever a race must have, filled in.
  const needed = await sql(`select column_name c, data_type t from information_schema.columns
                            where table_name = $1 and is_nullable = 'NO' and column_default is null`, [races]);
  const value = ({ c, t }) => (c === "club_id" ? CLUB : c === "kind" ? "race" : t === "date" ? day(12) : t.startsWith("timestamp") ? at(12) : t === "uuid" ? COACH : "Head");
  const race = (await one(`insert into ${races} (${needed.map((x) => x.c).join(",")}) values (${needed.map((_, i) => `$${i + 1}`).join(",")}) returning id`,
    needed.map(value))).id;
  const id = await saveWater(null, "Race boats", at(12), at(12, 8), { event: race });
  eq([(await water(id)).practice_id, (await water(id)).event_id], [null, race]);
  await saveWater(id, "Race boats", at(12, 9), at(12, 10));
  eq((await water(id)).practice_id, null);
});
await test("rowers and other clubs' coaches can't save or delete one", async () => {
  await refused(/coaches/, () => saveWater(null, "X", at(10), at(10, 8), { by: JACK }));
  await as(OTHER_COACH, "select delete_water_session($1)", [old.future]);
  if (!(await water(old.future))) throw new Error("deleted from outside");
});

// MARK: - The web's outing

await test("save_outing makes the pair; editing keeps it together", async () => {
  const p = await saveOuting(null, { title: "T".repeat(80), start: at(10), end: at(10, 8), squads: [SENIORS] });
  const boats = () => sql("select * from water_sessions where practice_id = $1", [p]);
  const ws = await boats();
  eq([ws.length, ws[0].meet_at, ws[0].plan, (await practice(p)).activity, await alerts("new_practice")], [1, "Dock", "Steady", "water", 0]);
  await saveOuting(p, { title: "Long steady", start: at(11), end: at(11, 9), squads: [SENIORS] });
  const after = await boats();
  eq([after.length, after[0].id, after[0].title, after[0].starts_at.toISOString(), after[0].ends_at.toISOString()],
    [1, ws[0].id, "Long steady", at(11), at(11, 9)]);
});
// What the web does for "This and the rest of the series" (saveOutingSeries): a week without boats gets a water session first.
await test("renaming and moving a series of outings keeps each week's plan, and none stops being an outing", async () => {
  const p = await saveOuting(null, { title: "Water", start: at(10), end: at(10, 8), until: day(24) });
  const series = (await practice(p)).series_id;
  const weeks = () => sql("select * from practices where series_id = $1 order by starts_at", [series]);
  const boats = () => sql("select ws.* from water_sessions ws join practices pr on pr.id = ws.practice_id where pr.series_id = $1 order by ws.starts_at", [series]);
  const [, second, third] = await weeks();
  await sql("update water_sessions set plan = 'Its own' where practice_id = $1", [second.id]);
  await sql("delete from water_sessions where practice_id = $1", [third.id]);
  const write = (id, w, practiceId, title) => call(COACH, "save_water_session($1,$2,$3::timestamptz,$4::timestamptz,$5,$6,$7,$8)",
    [id, title, w.starts_at.toISOString(), w.ends_at.toISOString(), w.meet_at ?? null, w.plan ?? null, practiceId, null]);
  const old = (await boats()).map((w) => w.id);
  await write(null, third, third.id, "Long row");
  await call(COACH, "update_practice($1,$2,$3,$4,$5::timestamptz,$6::timestamptz,$7::uuid[],$8,$9)",
    [p, true, "Long row", "Boathouse", at(10, 9), at(10, 11), [], true, "Europe/London"]);
  const told = await alerts("practice_changed");
  for (const w of (await boats()).filter((x) => old.includes(x.id))) await write(w.id, w, w.practice_id, "Long row");
  eq(await alerts("practice_changed"), told, "one alert for the whole change");
  eq((await weeks()).map((w) => [w.activity, w.title]), Array(3).fill(["water", "Long row"]));
  eq((await boats()).map((w) => [w.title, w.plan]), [["Long row", "Steady"], ["Long row", "Its own"], ["Long row", null]]);
  const starts = (await weeks()).map((w) => w.starts_at.toISOString());
  eq((await boats()).map((w) => w.starts_at.toISOString()), starts, "boats move with their week");
});
await test("a weekly outing makes a water session each week, and the rest can be changed together", async () => {
  const p = await saveOuting(null, { start: at(10), end: at(10, 8), until: day(24) });
  const series = (await practice(p)).series_id;
  const rows = () => sql(`select ws.title, ws.starts_at = pr.starts_at same from practices pr
                          join water_sessions ws on ws.practice_id = pr.id where pr.series_id = $1`, [series]);
  eq((await rows()).length, 3);
  await saveOuting(p, { title: "Power", rest: true, start: at(10, 7), end: at(10, 9) });
  eq(await rows(), Array(3).fill({ title: "Power", same: true }));
});
await test("an iPhone Water practice renamed is no longer an outing, unless it has boats", async () => {
  const rename = () => call(COACH, "update_practice($1, false, 'Circuits', null, $2::timestamptz, $3::timestamptz, '{}', true, 'Europe/London')",
    [waterPractice, at(6), at(6, 8)]);
  await db.exec("savepoint s");
  await rename();
  eq((await practice(waterPractice)).activity, null);
  await db.exec("rollback to s");
  await saveWater(null, "Boats", at(6), at(6, 8));
  await rename();
  eq((await practice(waterPractice)).activity, "water");
});

// MARK: - Erg sessions that ask

await test("an erg session that asks makes a practice and alerts nobody", async () => {
  const pr = await practice(await practiceOf(await saveErg(null, { audience: "squads", squads: [SENIORS] })));
  eq([pr.activity, pr.ends_at - pr.starts_at, pr.place, await alerts("new_practice"), await alerts("new_workout")], ["erg", 5_400_000, "Gym", 0, 0]);
  const sees = async (who) => (await as(who, "select id from practices where id = $1", [pr.id])).length;
  eq([await sees(JACK), await sees(TOM)], [1, 0]);
});
await test("asking needs a start time and a squad or the club", async () => {
  await refused(/start time/, () => saveErg(null, { time: null }));
  await refused(/club or its squads/, () => saveErg(null, { audience: "rowers", rowers: [JACK] }));
});
await test("switching Ask off alerts nobody, removes the answers and keeps the session; on again starts afresh", async () => {
  const w = await saveErg(null, {});
  const p = await practiceOf(w);
  await respond(JACK, p, "going");
  const n = await alerts();
  await saveErg(w, { ask: false });
  eq([(await practice(p)) === undefined, await practiceOf(w), await alerts()], [true, null, n]);
  await saveErg(w, {});
  eq((await sql("select * from attendance_responses where practice_id = $1", [await practiceOf(w)])).length, 0);
});
await test("Ask can't be switched off once there's a register", async () => {
  const w = await saveErg(null, {});
  await sql("insert into attendance_marks (practice_id, user_id, mark) values ($1, $2, 'present')", [await practiceOf(w), JACK]);
  await refused(/register/, () => saveErg(w, { ask: false }));
});
await test("the iPhone moving or deleting the erg session carries to its practice, and back", async () => {
  const w = await saveErg(null, {});
  const p = await practiceOf(w);
  await call(COACH, "update_workout($1, 'New name', $2::date, '18:30'::time, null, null, null, '[]'::jsonb, 'club', '{}', '{}')", [w, day(6)]);
  eq(await one(`select title, to_char(starts_at at time zone 'Europe/London', 'YYYY-MM-DD HH24:MI') t,
                ends_at - starts_at = interval '90 minutes' same from practices where id = $1`, [p]),
  { title: "New name", t: `${day(6)} 18:30`, same: true });
  await call(COACH, `update_practice($1, false, 'New name', null, ($2::text || ' 08:15')::timestamp at time zone 'Europe/London',
                     ($2::text || ' 09:15')::timestamp at time zone 'Europe/London', '{}', true, 'Europe/London')`, [p, day(7)]);
  eq(await one("select workout_date::text d, start_time::text t from coach_workouts where id = $1", [w]), { d: day(7), t: "08:15:00" });
  await call(COACH, "delete_workout($1)", [w]);
  eq((await practice(p)) === undefined, true);
});
await test("new squads and name given to an erg session's practice on the iPhone are kept", async () => {
  const w = await saveErg(null, { audience: "squads", squads: [SENIORS] });
  const p = await practiceOf(w);
  await call(COACH, `update_practice($1, false, 'Ladder', null, ($2::text || ' 07:00')::timestamp at time zone 'Europe/London',
                     ($2::text || ' 08:30')::timestamp at time zone 'Europe/London', $3::uuid[], true, 'Europe/London')`, [p, day(5), [NOVICES]]);
  const saved = () => one("select w.title, w.audience, array_agg(t.squad_id) squads from coach_workouts w join coach_workout_targets t on t.workout_id = w.id where w.id = $1 group by w.id", [w]);
  eq(await saved(), { title: "Ladder", audience: "squads", squads: [NOVICES] });
  await saveErg(w, { title: "Ladder", audience: "squads", squads: [NOVICES] });
  eq((await sql("select squad_id from practice_squads where practice_id = $1", [p])).map((x) => x.squad_id), [NOVICES]);
});
await test("cancelling an erg session's practice keeps the session", async () => {
  const w = await saveErg(null, {});
  await call(COACH, "cancel_practice($1, false)", [await practiceOf(w)]);
  eq(await practiceOf(w), null);
});

// MARK: - Answers, reminders, Needs doing, notes

await test("a coach answers for a rower; the rower's own answer clears who did", async () => {
  const answer = () => one("select answer, reason, answered_by from attendance_responses where practice_id = $1 and user_id = $2", [waterPractice, JACK]);
  await call(COACH, "coach_respond_practice($1, $2, 'cant', 'Ill')", [waterPractice, JACK]);
  eq(await answer(), { answer: "cant", reason: "Ill", answered_by: COACH });
  // In its own transaction in real life, so a later time.
  await sql("update attendance_responses set updated_at = now() - interval '1 hour', answered_by = null");
  await db.exec("alter table attendance_responses disable trigger attendance_responses_answered_by");
  await sql("update attendance_responses set answered_by = $1", [COACH]);
  await db.exec("alter table attendance_responses enable trigger attendance_responses_answered_by");
  await respond(JACK, waterPractice, "cant");
  eq((await answer()).answered_by, null);
});
await test("not by a rower, not for someone it isn't for, not once it has started", async () => {
  const going = (by, who) => call(by, "coach_respond_practice($1, $2, 'going', null)", [waterPractice, who]);
  await refused(/coaches/, () => going(JACK, TOM));
  await refused(/isn't for them/, () => going(COACH, OWNER));
  await sql("update practices set starts_at = now() - interval '1 minute' where id = $1", [waterPractice]);
  await refused(/register/, () => going(COACH, JACK));
});
await test("reminders are logged for the session's rowers and read by coaches only", async () => {
  await call(COACH, "log_reminder($1, $2::uuid[])", [waterPractice, [JACK, OWNER]]);
  eq((await as(COACH2, "select user_id from practice_reminders")).map((r) => r.user_id), [JACK]);
  eq((await as(JACK, "select * from practice_reminders")).length, 0);
});
await test("a ticked line is shared by coaches, can be undone, and keeps its facts", async () => {
  await call(COACH, "set_follow_up_done($1, 'comingLess:x', '4 of 9', true)", [CLUB]);
  eq(await as(COACH2, "select item_key, facts from follow_up_done"), [{ item_key: "comingLess:x", facts: "4 of 9" }]);
  eq((await as(JACK, "select * from follow_up_done")).length, 0);
  await call(COACH2, "set_follow_up_done($1, 'comingLess:x', '', false)", [CLUB]);
  eq((await sql("select * from follow_up_done")).length, 0);
  await refused(/coaches/, () => call(OTHER_COACH, "set_follow_up_done($1, 'x', '', true)", [CLUB]));
});
await test("two coaches' notes are never overwritten", async () => {
  const save = (who, text, base) => call(who, "save_session_note($1, $2, $3::timestamptz)", [waterPractice, text, base]);
  const first = await save(COACH, "Windy", null);
  eq(first.saved, true);
  const clash = await save(COACH2, "Flat", null);
  eq([clash.saved, clash.text], [false, "Windy"]);
  eq((await save(COACH2, "Windy, then flat", first.updated_at)).saved, true);
  const late = await save(COACH, "Lost?", first.updated_at);
  eq([late.saved, late.text], [false, "Windy, then flat"]);
  eq((await as(JACK, "select * from session_notes")).length, 0);
});
await test("a rower note is read by coaches, never by its rower, even one who coaches", async () => {
  const jack = await call(COACH, "add_rower_note($1, 'Catches late', $2, null)", [JACK, waterPractice]);
  await call(COACH2, "add_rower_note($1, 'Tired this week', null, null)", [COACH]);
  const seen = async (who) => (await as(who, "select text from rower_notes order by text")).map((r) => r.text);
  eq([await seen(COACH), await seen(COACH2), await seen(JACK), await seen(OTHER_COACH)],
    [["Catches late"], ["Catches late", "Tired this week"], [], []]);
  await refused(/wrote it/, () => call(COACH2, "update_rower_note($1, 'Mine now')", [jack]));
  await call(OWNER, "delete_rower_note($1)", [jack]);
  eq((await sql("select * from rower_notes where id = $1", [jack])).length, 0);
});
await test("nobody writes to the new tables or calls the helpers directly", async () => {
  for (const table of ["practice_reminders", "follow_up_done", "session_notes", "rower_notes", "entered_test_history", "announcement_squads"]) {
    await refused(/permission denied/, () => as(COACH, `delete from ${table}`));
  }
  await refused(/permission denied/, () => as(COACH, "select drop_practice($1)", [waterPractice]));
});

// MARK: - Test times

const testDay = async (days, key = "2k") =>
  (await one("insert into coach_workouts (club_id, created_by, title, workout_date, test_key) values ($1, $2, 'Test', $3, $4) returning id", [CLUB, COACH, day(days), key])).id;
const record = async (w, ms, m = 2000) =>
  (await call(COACH, "record_test_times($1, $2::jsonb)", [w, JSON.stringify([{ user_id: JACK, distance_m: m, time_ms: ms }])]))[0];
/** Jack's entered time for a test, as "metres in ms". */
const current = async (key = "2k") =>
  (await sql("select distance_m, time_ms::int ms from declared_bests where user_id = $1 and entered_test_key(distance_m, time_ms) = $2", [JACK, key]))
    .map((r) => `${r.distance_m} in ${r.ms}`);
const onBoard = async () => (await sql("select time_ms::int ms from entered_results where user_id = $1", [JACK])).map((r) => r.ms);
const history = async () => (await sql("select time_ms::int ms from entered_test_history where user_id = $1 order by time_ms", [JACK])).map((r) => r.ms);
const result = (r) => [r.is_pb, r.is_current];

await test("a slower newer time becomes the current one; the faster one is kept and stays the PB", async () => {
  eq(result(await record(await testDay(-30), 400_000)), [true, true]);
  eq(result(await record(await testDay(-1), 410_000)), [false, true]);
  eq([await current(), await onBoard(), await history()], [["2000 in 410000"], [410_000], [400_000, 410_000]]);
});
await test("a time from an older date only joins the history", async () => {
  await record(await testDay(-1), 410_000);
  eq(result(await record(await testDay(-30), 400_000)), [true, false]);
  eq(await current(), ["2000 in 410000"]);
});
await test("a mistyped time saved again is corrected, not left as the PB", async () => {
  const w = await testDay(-1);
  await record(w, 300_000);
  eq((await record(w, 400_000)).is_pb, true);
  eq([await history(), await current()], [[400_000], ["2000 in 400000"]]);
});
await test("the rower's own sign-up time is kept, even from the same day", async () => {
  await as(JACK, "insert into declared_bests (distance_m, time_ms, set_on) values (2000, 395000, $1::date)", [day(-1)]);
  eq(result(await record(await testDay(-1), 400_000)), [false, true]);
  eq(await history(), [395_000, 400_000]);
});
await test("the coach's Add a score follows the same rule, and deleting the newer brings the older back", async () => {
  const add = (ms, d) => call(COACH, "coach_set_declared_best($1, 2000, $2, $3::date)", [JACK, ms, day(d)]);
  await add(400_000, -20);
  await add(410_000, -2);
  eq([await current(), await history()], [["2000 in 410000"], [400_000, 410_000]]);
  await call(COACH, "coach_delete_declared_best($1)", [(await one("select id from declared_bests where user_id = $1", [JACK])).id]);
  eq([await current(), await history()], [["2000 in 400000"], [400_000]]);
});
await test("timed tests go by metres, more being better", async () => {
  await record(await testDay(-20, "30min"), 1_800_000, 8000);
  eq(result(await record(await testDay(-1, "30min"), 1_800_000, 7900)), [false, true]);
  eq(await current("30min"), ["7900 in 1800000"]);
});
await test("a time for another test, another club's rower or a club test is refused, and nothing is saved", async () => {
  const w = await testDay(-1), clubTest = await testDay(-1, `club:${uid(5)}`);
  const save = (id, rows) => call(COACH, "record_test_times($1, $2::jsonb)", [id, JSON.stringify(rows)]);
  const good = { user_id: JACK, distance_m: 2000, time_ms: 400_000 };
  await refused(/isn't for this test/, () => save(w, [good, { user_id: TOM, distance_m: 5000, time_ms: 1_100_000 }]));
  await refused(/rowers you coach/, () => save(w, [good, { ...good, user_id: OTHER_COACH }]));
  await refused(/standard test/, () => save(clubTest, []));
  eq(await history(), []);
});
await test("the rower and coaches read the history; other rowers don't", async () => {
  await record(await testDay(-1), 400_000);
  const seen = async (who) => (await as(who, "select * from entered_test_history")).length;
  eq([await seen(JACK), await seen(COACH2), await seen(TOM), await seen(OTHER_COACH)], [1, 1, 0, 0]);
});

// MARK: - Announcements

const post = (squads) => call(COACH, "post_announcement('Kit', null, $1::timestamptz, true, $2::uuid[])", [at(5), squads]);
const sees = async (who, id) => (await as(who, "select id from announcements where id = $1", [id])).length;
await test("a squad's announcement is seen and alerted only to that squad, and seen by coaches and owners", async () => {
  const id = await post([SENIORS]);
  eq([await sees(JACK, id), await sees(TOM, id), await sees(COACH2, id), await sees(OWNER, id), await sees(OTHER_COACH, id)], [1, 0, 1, 1, 0]);
  eq((await sql("select recipient_id from notifications where announcement_id = $1", [id])).map((r) => r.recipient_id), [JACK]);
});
await test("the iPhone still posts to the whole club, and its edit keeps the squads", async () => {
  const all = await call(COACH, "post_announcement('All', null, $1::timestamptz, false)", [at(5)]);
  eq([await sees(JACK, all), await sees(TOM, all)], [1, 1]);
  const id = await post([SENIORS]);
  await call(COACH, "update_announcement($1, 'Kit day', null, $2::timestamptz)", [id, at(6)]);
  eq([await sees(JACK, id), await sees(TOM, id)], [1, 0]);
  await call(COACH, "update_announcement($1, 'Kit day', null, $2::timestamptz, $3::uuid[])", [id, at(6), []]);
  eq(await sees(TOM, id), 1);
});
await test("a deleted squad's announcement stays hidden from everyone else", async () => {
  const id = await post([SENIORS]);
  await sql("delete from squads where id = $1", [SENIORS]);
  eq([await sees(JACK, id), await sees(TOM, id), await sees(COACH, id)], [0, 0, 1]);
});

// MARK: - Quiet sessions, reminders, the weekly question, crews and coxes (2026-12-15-attendance-and-crews.sql)

const told = async (kind) => (await sql("select recipient_id r from notifications where kind = $1 order by r", [kind])).map((x) => x.r);
const addPractice = async (start, o = {}) =>
  (await one(`insert into practices (club_id, title, starts_at, ends_at, remind, cancelled)
              values ($1, 'Session', $2::timestamptz, $2::timestamptz + interval '90 minutes', $3, $4) returning id`,
    [o.club ?? CLUB, start, o.remind ?? true, o.cancelled ?? false])).id;
const inMinutes = (n) => new Date(Date.now() + n * 60_000).toISOString();
/** A workout whose start is `minutes` from now, or with no time, set for today in London. */
const addWorkout = async (minutes) =>
  (await one(`insert into coach_workouts (club_id, created_by, title, workout_date, start_time, pieces, audience, time_zone)
    select $1, $2, 'UT2', (t at time zone 'Europe/London')::date, case when $3::int is null then null else (t at time zone 'Europe/London')::time end, '[]', 'club', 'Europe/London'
    from (select now() + coalesce($3::int, 0) * interval '1 minute' as t) x returning id`, [CLUB, COACH, minutes])).id;

await test("a plain practice and a plain workout alert nobody", async () => {
  await call(COACH, "create_practice('Gym', null, $1::timestamptz, $2::timestamptz, '{}'::uuid[], null, true, 'Europe/London')", [at(3), at(3, 8)]);
  await saveErg(null, { ask: false });
  eq(await alerts(), before);
});
await test("a changed session still alerts", async () => {
  const p = await addPractice(at(3));
  await call(COACH, "update_practice($1, false, 'Gym', null, $2::timestamptz, $3::timestamptz, '{}'::uuid[], true, 'Europe/London')", [p, at(4), at(4, 8)]);
  eq(await told("practice_changed"), [JACK, TOM, SAM]);
});
await test("a session set an hour ahead reminds once, not those who can't; one three hours ahead waits", async () => {
  const soon = await addPractice(inMinutes(60));
  await addPractice(inMinutes(180));
  await respond(TOM, soon, "cant");
  await sql("select queue_practice_reminders()");
  await sql("select queue_practice_reminders()");
  eq(await told("practice_reminder"), [COACH, JACK, SAM]);
});
await test("a workout outside any session reminds once, unless it was posted or the rower turned it off", async () => {
  const w = await addWorkout(60);
  await addWorkout(180);
  await sql("insert into notification_settings (user_id, new_workouts) values ($1, false)", [TOM]);
  await sql("select queue_workout_reminders(now())");
  await sql("select queue_workout_reminders(now())");
  eq([await told("workout_reminder"), (await sql("select distinct workout_id w from notifications where kind = 'workout_reminder'")).map((x) => x.w)], [[COACH, JACK, SAM], [w]]);
});
await test("a workout inside a session that reminds has no reminder of its own", async () => {
  await addPractice(inMinutes(50));
  await addWorkout(60);
  await sql("select queue_workout_reminders(now())");
  eq(await told("workout_reminder"), []);
});
await test("a workout with no time reminds from 08:00 on its day", async () => {
  const w = await addWorkout(null);
  await sql("update coach_workouts set workout_date = '2027-01-12' where id = $1", [w]);
  const run = async (when) => { await sql("select queue_workout_reminders($1::timestamptz)", [when]); return (await told("workout_reminder")).length; };
  eq([await run("2027-01-11T12:00:00Z"), await run("2027-01-12T07:55:00Z"), await run("2027-01-12T08:00:00Z"), await run("2027-01-12T08:05:00Z")], [0, 0, 4, 4]);
});

await test("a cancelled erg session reminds nobody, until it is asked about again", async () => {
  const start = new Date(Date.now() + 60 * 60_000);
  const w = await saveErg(null, { title: "Cancelled erg", date: start.toISOString().slice(0, 10), time: start.toISOString().slice(11, 16), tz: "UTC" });
  await call(COACH, "cancel_practice($1, false)", [await practiceOf(w)]);
  await sql("delete from notifications");
  await sql("select queue_workout_reminders(now())");
  eq(await told("workout_reminder"), []);
  eq((await one("select remind r from coach_workouts where id = $1", [w])).r, false);
  await sql("update coach_workouts set start_time = start_time + interval '5 minutes' where id = $1", [w]);
  eq((await one("select remind r from coach_workouts where id = $1", [w])).r, true);
});

// 2027-01-15 is a Friday; the next weeks start Monday 18 and Sunday 17 January.
const ask = async (when) => { await sql("select queue_availability_asks($1::timestamptz)", [when]); return told("availability_ask"); };
await test("the weekly question goes once, on Friday at 18:00, to rowers with something unanswered", async () => {
  const [a, b] = [await addPractice("2027-01-18T06:00:00Z"), await addPractice("2027-01-24T09:00:00Z")];
  await addPractice("2027-01-16T09:00:00Z");
  await respond(JACK, a, "going");
  await respond(JACK, b, "cant");
  await respond(TOM, a, "going");
  eq(await ask("2027-01-15T17:55:00Z"), [], "before 18:00");
  eq(await ask("2027-01-14T18:30:00Z"), [], "on Thursday");
  eq(await ask("2027-01-15T18:00:00Z"), [TOM, SAM]);
  eq(await ask("2027-01-15T18:05:00Z"), [TOM, SAM], "a second run");
  await call(COACH, "set_club_availability_day(6)");
  eq(await ask("2027-01-16T18:00:00Z"), [TOM, SAM], "the day changed after it went");
});
await test("nobody is asked about an empty week, and sessions added that evening still are", async () => {
  await addPractice("2027-01-27T06:00:00Z");
  await addPractice("2027-01-20T06:00:00Z", { cancelled: true });
  eq(await ask("2027-01-15T18:00:00Z"), []);
  await addPractice("2027-01-20T06:00:00Z");
  eq(await ask("2027-01-15T19:00:00Z"), [JACK, TOM, SAM]);
});
await test("a club whose week starts on Sunday is asked about that week; Off asks nobody", async () => {
  await call(COACH, "set_club_week_start('sunday')");
  await addPractice("2027-01-17T09:00:00Z");
  await call(COACH, "set_club_availability_day(null)");
  eq(await ask("2027-01-15T18:00:00Z"), []);
  await call(COACH, "set_club_availability_day(5)");
  eq(await ask("2027-01-15T18:00:00Z"), [JACK, TOM, SAM]);
});
await test("asked on a Sunday, a Monday club means the week starting tomorrow", async () => {
  await call(COACH, "set_club_availability_day(7)");
  await addPractice("2027-01-18T06:00:00Z");
  eq(await ask("2027-01-17T18:00:00Z"), [JACK, TOM, SAM]);
});
await test("Practice reminders off means no weekly question; a coach in a squad is asked", async () => {
  await addPractice("2027-01-18T06:00:00Z");
  await sql("insert into notification_settings (user_id, practice_reminders) values ($1, false)", [JACK]);
  await sql("insert into squad_members (squad_id, user_id) values ($1, $2)", [SENIORS, COACH]);
  eq(await ask("2027-01-15T18:00:00Z"), [COACH, TOM, SAM]);
});
await test("nobody is asked after 21:00, nor again when the week's first day changes", async () => {
  await addPractice("2027-01-20T06:00:00Z");
  eq(await ask("2027-01-15T21:00:00Z"), [], "at 21:00");
  eq(await ask("2027-01-15T20:55:00Z"), [JACK, TOM, SAM]);
  await call(COACH, "set_club_week_start('sunday')");
  await call(COACH, "set_club_availability_day(6)");
  eq(await ask("2027-01-16T18:00:00Z"), [JACK, TOM, SAM]);
});
await test("only coaches choose the day, and it has to be a day", async () => {
  await refused(/coaches/, () => call(JACK, "set_club_availability_day(1)"));
  await refused(/day of the week/, () => call(COACH, "set_club_availability_day(8)"));
});

const askCrew = (p, rowers, by = COACH, boat = "8+") => call(by, "ask_for_crew($1, $2, $3::uuid[])", [p, boat, rowers]);
await test("asking for a crew alerts only those asked, and the answer is the session's", async () => {
  const p = await addPractice(at(1));
  const id = await askCrew(p, [JACK, TOM]);
  eq((await sql("select recipient_id r, practice_id p, crew_request_id c from notifications where kind = 'crew_ask' order by r")).map((x) => [x.r, x.p, x.c]), [[JACK, p, id], [TOM, p, id]]);
  await respond(JACK, p, "going");
  eq((await as(COACH2, "select user_id u from attendance_responses where practice_id = $1 and answer = 'going'", [p])).map((x) => x.u), [JACK]);
});
await test("a rower sees only being asked themselves; coaches see everyone; others nothing", async () => {
  const id = await askCrew(await addPractice(at(1)), [JACK, TOM]);
  const sees = async (who) => [
    (await as(who, "select 1 from crew_requests where id = $1", [id])).length,
    (await as(who, "select 1 from crew_request_rowers where request_id = $1", [id])).length,
  ];
  eq([await sees(JACK), await sees(SAM), await sees(COACH2), await sees(OTHER_COACH)], [[1, 1], [0, 0], [1, 2], [0, 0]]);
});
await test("a crew can't be asked for by a rower, another club, for a past or cancelled session, a made-up boat or nobody", async () => {
  const p = await addPractice(at(1));
  await refused(/coaches/, () => askCrew(p, [JACK], TOM));
  await refused(/coaches/, () => askCrew(p, [JACK], OTHER_COACH));
  await refused(/started/, async () => askCrew(await addPractice(inMinutes(-10)), [JACK]));
  await refused(/cancelled/, async () => askCrew(await addPractice(at(1), { cancelled: true }), [JACK]));
  await refused(/Choose a boat/, () => askCrew(p, [JACK], COACH, "9+"));
  await refused(/at least one rower/, () => askCrew(p, []));
  await refused(/at least one rower/, () => askCrew(p, [OTHER_COACH]));
});
await test("only rowers the session is for are asked", async () => {
  const p = await saveOuting(null, { start: at(2), end: at(2, 8), squads: [SENIORS] });
  await askCrew(p, [JACK, TOM]);
  eq(await told("crew_ask"), [JACK]);
});

await test("a cox sees every published boat and its crew, never an unpublished one, and nobody else does", async () => {
  const id = await saveWater(null, "Outing", at(3), at(3, 8));
  const boat = async (name, sent, seats) => {
    const b = (await one("insert into session_boats (session_id, name, boat_type, sent_at) values ($1, $2, '8+', $3) returning id", [id, name, sent ? new Date() : null])).id;
    for (const [seat, user] of seats) await sql("insert into session_boat_seats (boat_id, seat, user_id) values ($1, $2, $3)", [b, seat, user]);
  };
  await boat("M1", true, [[0, SAM], [1, JACK]]);
  await boat("W1", true, [[1, COACH]]);
  await boat("Draft", false, [[1, TOM]]);
  const sees = async (who) => (await as(who, "select b.name, (select count(*)::int from session_boat_seats s where s.boat_id = b.id) n from session_boats b where b.session_id = $1 order by b.name", [id])).map((b) => [b.name, b.n]);
  eq([await sees(SAM), await sees(TOM)], [[["M1", 2]], []], "before choosing Cox");
  await sql("update profiles set side = 'cox' where id in ($1, $2)", [SAM, TOM]);
  eq(await sees(SAM), [["M1", 2], ["W1", 1]], "Sam");
  eq(await sees(TOM), [["M1", 2], ["W1", 1]], "a cox in no boat");
  eq((await as(TOM, "select 1 from water_sessions where id = $1", [id])).length, 1);
  const draft = await saveWater(null, "Not published", at(4), at(4, 8));
  eq((await as(SAM, "select 1 from water_sessions where id = $1", [draft])).length, 0);
  await sql("update profiles set side = 'cox' where id = $1", [OTHER_COACH]);
  eq(await sees(OTHER_COACH), [], "another club's cox");
});

await test("a boat remembers it was published when its crew changes, and only then", async () => {
  await db.exec(CHANGED);
  await db.exec(CHANGED);
  const id = await saveWater(null, "Changed", at(5), at(5, 8));
  const save = (boat, name, seats, colour = null) => call(COACH, "save_session_boat($1::uuid, $2::uuid, $3, '2x', 'stroke', null, $4::jsonb, false, $5)", [boat, id, name, JSON.stringify(seats), colour]);
  const crew = [{ seat: 1, user: JACK }, { seat: 2, user: TOM }];
  const b = await save(null, "Double", crew);
  const state = async () => {
    const r = await one("select sent_at, last_sent_at from session_boats where id = $1", [b]);
    return [r.sent_at !== null, r.last_sent_at !== null];
  };
  eq(await state(), [false, false], "new");
  await save(b, "Double", [crew[0]]);
  eq(await state(), [false, false], "changed, never published");
  await call(COACH, "send_water_session($1::uuid)", [id]);
  eq(await state(), [true, true], "published");
  await save(b, "Double", [crew[0]], "#E5484D");
  eq(await state(), [true, true], "a colour isn't a change");
  await save(b, "Double", crew);
  eq(await state(), [false, true], "changed since published");
  await save(b, "Our double", crew);
  eq(await state(), [false, true], "changed again");
  await call(COACH, "send_water_session($1::uuid)", [id]);
  eq(await state(), [true, true], "published again");
});

await test("saving a saved crew's boat keeps the link and leaves the crew alone", async () => {
  const id = await saveWater(null, "Linked", at(6), at(6, 8));
  const crew = JSON.stringify([{ seat: 1, user: JACK }]), other = JSON.stringify([{ seat: 1, user: TOM }]);
  const b = await call(COACH, "save_session_boat(null, $1::uuid, 'Double', '2x', 'stroke', null, $2::jsonb, true, null)", [id, crew]);
  const saved = (await one("select saved_boat_id s from session_boats where id = $1", [b])).s;
  const save = (who) => call(who, "save_linked_boat($1::uuid, $2::uuid, 'Double', '2x', 'stroke', null, $3::jsonb, null)", [b, id, other]);
  eq(await save(COACH), b);
  eq((await one("select saved_boat_id s from session_boats where id = $1", [b])).s, saved, "still linked");
  eq((await sql("select user_id u from session_boat_seats where boat_id = $1", [b])).map((r) => r.u), [TOM], "the boat changed");
  eq((await sql("select user_id u from saved_boat_seats where saved_boat_id = $1", [saved])).map((r) => r.u), [JACK], "the crew didn't");
  await refused(/coaches/, () => save(TOM));
  await refused(/coaches/, () => save(OTHER_COACH));
});

console.log(failed === 0 ? "\nAll passed." : `\n${failed} failed.`);
process.exit(failed === 0 ? 0 : 1);
