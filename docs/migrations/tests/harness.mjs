// What the migration tests share: an in-memory Postgres holding the whole production setup, a made-up club, and helpers.
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const { PGlite } = await import(pathToFileURL(createRequire(process.cwd() + "/").resolve("@electric-sql/pglite")).href);
export const read = (path) => readFileSync(fileURLToPath(new URL(`../../../${path}`, import.meta.url)), "utf8");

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
  grant all on storage.objects, storage.buckets to anon, authenticated, service_role;
  create function storage.foldername(n text) returns text[] language sql as $$ select trim_array(string_to_array(n, '/'), 1) $$;
  create function storage.filename(n text) returns text language sql as $$ select n $$;
  create table cron.job (jobid bigserial, jobname text);
  create function cron.schedule(a text, b text, c text) returns bigint language sql as $$ select 1::bigint $$;
  create function cron.unschedule(a bigint) returns boolean language sql as $$ select true $$;
  create function cron.unschedule(a text) returns boolean language sql as $$ select true $$;
  create publication supabase_realtime;`);
// No default privileges here: new Supabase projects don't have them (since 2026-05-30), so the setup file must grant its own.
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
const finish = () => {
  console.log(failed === 0 ? "\nAll passed." : `\n${failed} failed.`);
  process.exit(failed === 0 ? 0 : 1);
};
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

export { CLUB, COACH, COACH2, JACK, NOVICES, OTHER_COACH, OWNER, SAM, SENIORS, TOM, alerts, as, at, call, day, db, eq, finish, one, practice, practiceOf, refused, respond, saveErg, saveOuting, saveWater, sql, test, uid, water };
