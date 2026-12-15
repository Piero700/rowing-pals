// Tests docs/migrations/2026-12-15-web-phase-3.sql on an in-memory Postgres. How to run it: README.md beside this file.
import { read, CLUB, COACH, JACK, TOM, SAM, SENIORS, NOVICES, OTHER_COACH, alerts, as, at, call, db, eq, finish, one, practice, refused, respond, saveErg,
  saveOuting, sql, test, uid } from "./harness.mjs";

const MIGRATION = read("docs/migrations/2026-12-15-web-phase-3.sql");
await db.exec(MIGRATION);
await db.exec(MIGRATION);

// MARK: - Helpers

const LONDON = "Europe/London";
const answerOf = (p, user) => one("select answer, reason from attendance_responses where practice_id = $1 and user_id = $2", [p, user]);
const note = (user, p, answer, reason) => call(user, "respond_practice($1, $2, $3)", [p, answer, reason]);
const coming = (user, ids) => as(user, "select * from session_coming($1::uuid[])", [ids]);
const copy = (practices, workouts = [], who = COACH) =>
  call(who, "copy_sessions_to_next_week($1::uuid[], $2::uuid[], $3)", [practices, workouts, LONDON]);
const move = (p, day, rest = false, who = COACH) => call(who, "move_session($1, $2::date, $3, $4)", [p, day, rest, LONDON]);
const repeat = (p, until, who = COACH) => call(who, "repeat_session($1, $2::date, $3)", [p, until, LONDON]);
const count = async (table) => (await one(`select count(*)::int n from ${table}`)).n;
const local = async (id, column = "starts_at") =>
  (await one(`select to_char(${column} at time zone 'Europe/London', 'YYYY-MM-DD HH24:MI') t from practices where id = $1`, [id])).t;
const dayOf = (days) => at(days).slice(0, 10);
const outing = (days = 5, o = {}) => saveOuting(null, { start: at(days), end: at(days, 8), ...o });
const copies = (of) => sql("select * from practices where id <> $1 order by starts_at", [of]);
/** A workout that doesn't ask, as the database keeps it. */
const quietErg = (days, o = {}) => saveErg(null, { ask: false, date: dayOf(days), ...o });

// MARK: - Notes

await test("a note is kept with Available and with Can't, and goes with the answer", async () => {
  const p = await outing();
  await note(JACK, p, "going", "  Only the first hour ");
  eq(await answerOf(p, JACK), { answer: "going", reason: "Only the first hour" });
  await note(JACK, p, "cant", "Ill");
  eq(await answerOf(p, JACK), { answer: "cant", reason: "Ill" });
  await note(JACK, p, "going", null);
  eq(await answerOf(p, JACK), { answer: "going", reason: null });
});
await test("checking in keeps a note and drops a reason", async () => {
  const p = await outing();
  await note(JACK, p, "going", "First hour");
  await note(TOM, p, "cant", "Ill");
  await sql("update practices set starts_at = now() + interval '10 minutes', ends_at = now() + interval '2 hours' where id = $1", [p]);
  // That moved the day, so they answer again.
  await note(JACK, p, "going", "First hour");
  await note(TOM, p, "cant", "Ill");
  await call(JACK, "check_in_practice($1)", [p]);
  await call(TOM, "check_in_practice($1)", [p]);
  eq([await answerOf(p, JACK), await answerOf(p, TOM)], [{ answer: "going", reason: "First hour" }, { answer: "going", reason: null }]);
});
await test("an older iPhone sending the note as the reason for Can't doesn't keep it", async () => {
  const p = await outing();
  await note(JACK, p, "going", "First hour");
  await note(JACK, p, "cant", "First hour");
  eq(await answerOf(p, JACK), { answer: "cant", reason: null });
  await note(JACK, p, "cant", "Ill");
  await note(JACK, p, "cant", "Ill");
  eq((await answerOf(p, JACK)).reason, "Ill");
});
await test("a note is kept with Yes to a race", async () => {
  const e = uid(301);
  await sql("insert into club_events (id, club_id, kind, name, first_day, last_day) values ($1,$2,'race','BUCS',$3,$3)", [e, CLUB, dayOf(40)]);
  await call(JACK, "respond_event($1, 'yes', 'Back by 4')", [e]);
  eq(await one("select answer, reason from event_responses where event_id = $1", [e]), { answer: "yes", reason: "Back by 4" });
});
await test("a coach confirming Available keeps the rower's note; a new answer doesn't", async () => {
  const p = await outing();
  await note(JACK, p, "going", "First hour");
  const coach = (answer, reason = null) => call(COACH, "coach_respond_practice($1, $2, $3, $4)", [p, JACK, answer, reason]);
  await coach("going");
  eq((await answerOf(p, JACK)).reason, "First hour");
  await coach("cant");
  eq((await answerOf(p, JACK)).reason, null);
  await coach("going", "Told me");
  eq((await answerOf(p, JACK)).reason, "Told me");
});
await test("a rower still can't read anyone else's answer or note", async () => {
  const p = await outing();
  await note(JACK, p, "going", "First hour");
  eq(await as(TOM, "select * from attendance_responses where practice_id = $1", [p]), []);
});

// MARK: - Who is coming

await test("a rower sees how many, and only the names of those coming", async () => {
  const p = await outing();
  await note(TOM, p, "going", "secret note");
  await note(SAM, p, "cant", "secret reason");
  await respond(JACK, p, "going");
  eq(await coming(JACK, [p]), [{ practice_id: p, going: 2, cant: 1, names: ["Jack", "Tom"] }]);
  eq(await coming(SAM, [p]), await coming(JACK, [p]));
});
await test("nothing for a session that isn't theirs, is cancelled, or is another club's", async () => {
  const p = await outing(5, { squads: [SENIORS] });
  await respond(JACK, p, "going");
  eq([await coming(TOM, [p]), await coming(OTHER_COACH, [p])], [[], []]);
  eq((await coming(JACK, [p])).length, 1);
  await sql("update practices set cancelled = true where id = $1", [p]);
  eq(await coming(JACK, [p]), []);
});
await test("someone blocked either way is counted, not named", async () => {
  const p = await outing();
  await respond(TOM, p, "going");
  await respond(SAM, p, "going");
  await sql("insert into blocks (blocker_id, blocked_id) values ($1, $2), ($3, $1)", [JACK, TOM, SAM]);
  eq(await coming(JACK, [p]), [{ practice_id: p, going: 2, cant: 0, names: [] }]);
});
await test("someone who has left the squad isn't counted", async () => {
  const p = await outing(5, { squads: [SENIORS, NOVICES] });
  await respond(JACK, p, "going");
  await respond(TOM, p, "going");
  await sql("delete from squad_members where user_id = $1", [TOM]);
  eq((await coming(JACK, [p]))[0].names, ["Jack"]);
});

// MARK: - Another day asks again

const iphoneMove = (p, start, end) =>
  call(COACH, "update_practice($1, false, 'Outing', null, $2::timestamptz, $3::timestamptz, '{}', true, 'Europe/London')", [p, start, end]);
await test("a new day clears answers, from the iPhone too; a new time keeps them", async () => {
  const p = await outing();
  await note(JACK, p, "going", "First hour");
  await iphoneMove(p, at(5, 9), at(5, 11));
  eq((await answerOf(p, JACK)).reason, "First hour");
  await iphoneMove(p, at(6, 9), at(6, 11));
  eq(await answerOf(p, JACK), undefined);
});
await test("an erg session moved by its own form asks again", async () => {
  const w = await saveErg(null, { date: dayOf(5) });
  const p = (await one("select practice_id p from coach_workouts where id = $1", [w])).p;
  await respond(JACK, p, "going");
  await saveErg(w, { date: dayOf(6) });
  eq(await answerOf(p, JACK), undefined);
});
await test("a session with a register keeps its answers", async () => {
  const p = await outing();
  await respond(JACK, p, "going");
  await sql("insert into attendance_marks (practice_id, user_id, mark) values ($1, $2, 'present')", [p, JACK]);
  await sql("update practices set starts_at = starts_at + interval '1 day', ends_at = ends_at + interval '1 day' where id = $1", [p]);
  eq((await answerOf(p, JACK)).answer, "going");
});
await test("the two-hour reminder goes out again for the new day", async () => {
  const p = await outing();
  await sql("insert into notifications (recipient_id, actor_id, kind, club_id, practice_id) values ($1,$2,'practice_reminder',$3,$4)", [JACK, COACH, CLUB, p]);
  await move(p, dayOf(6));
  eq(await alerts("practice_reminder"), 0);
});

// MARK: - Copy

await test("copying an outing takes its squads, meeting place and plan, not its answers, and alerts nobody", async () => {
  const p = await outing(5, { squads: [SENIORS] });
  await respond(JACK, p, "going");
  const before = await alerts();
  eq(await copy([p]), 1);
  const [c] = await copies(p);
  eq([c.title, c.activity, c.series_id, c.place, await local(c.id)], ["Outing", "water", null, "Boathouse",
    await (async () => (await one("select to_char((starts_at at time zone 'Europe/London') + interval '7 days', 'YYYY-MM-DD HH24:MI') t from practices where id = $1", [p])).t)()]);
  eq((await sql("select squad_id s from practice_squads where practice_id = $1", [c.id])).map((r) => r.s), [SENIORS]);
  eq(await sql("select title, meet_at, plan from water_sessions where practice_id = $1", [c.id]), [{ title: "Outing", meet_at: "Dock", plan: "Steady" }]);
  eq([await count("attendance_responses"), await count("session_boats"), await alerts()], [1, 0, before]);
});
await test("copying a gym session takes its plan", async () => {
  const p = uid(310);
  await sql(`insert into practices (id, club_id, title, starts_at, ends_at, kind, plan, rounds) values ($1,$2,'Legs',$3,$4,'weights','[{"a":1}]',3)`, [p, CLUB, at(5), at(5, 8)]);
  await copy([p]);
  const [c] = await copies(p);
  eq([c.title, c.kind, c.plan, c.rounds], ["Legs", "weights", [{ a: 1 }], 3]);
});
await test("copying an erg session that asks takes its erg session, linked to the copy", async () => {
  const w = await saveErg(null, { date: dayOf(5), squads: [NOVICES], audience: "squads" });
  const p = (await one("select practice_id p from coach_workouts where id = $1", [w])).p;
  eq(await copy([p]), 1);
  const [c] = await copies(p);
  const cw = await one("select *, to_char(workout_date, 'YYYY-MM-DD') d from coach_workouts where practice_id = $1", [c.id]);
  eq([cw.title, cw.zone, cw.d, c.activity], ["Erg", "UT2", dayOf(12), "erg"]);
  eq((await sql("select squad_id s from coach_workout_targets where workout_id = $1", [cw.id])).map((r) => r.s), [NOVICES]);
});
await test("copying an erg session that doesn't ask makes no session to answer", async () => {
  const w = await quietErg(5, { audience: "rowers", rowers: [JACK] });
  const n = await count("practices");
  eq(await copy([], [w]), 1);
  eq([await count("practices"), await count("coach_workouts")], [n, 2]);
  eq((await one("select user_id u from coach_workout_targets where workout_id <> $1", [w])).u, JACK);
});
await test("a copy keeps its clock time when the clocks change", async () => {
  // The next time the UK clocks change, from a few days before.
  const p = uid(311);
  const change = await one(`select d::date::text d from generate_series(current_date + 8, current_date + 300, interval '1 day') d
    where extract(hour from (d at time zone 'Europe/London') - ((d + interval '7 days') at time zone 'Europe/London') + interval '7 days') <> 0 limit 1`);
  if (!change) throw new Error("found no clock change");
  await sql(`insert into practices (id, club_id, title, starts_at, ends_at)
    values ($1,$2,'Gym',($3::date + time '07:00') at time zone 'Europe/London',($3::date + time '08:30') at time zone 'Europe/London')`, [p, CLUB, change.d]);
  await copy([p]);
  const [c] = await copies(p);
  eq([(await local(c.id)).slice(11), (await local(c.id, "ends_at")).slice(11)], ["07:00", "08:30"]);
  if ((c.starts_at - (await practice(p)).starts_at) % 864e5 === 0) throw new Error("the clocks didn't change in between");
});
await test("one that can't be copied stops them all", async () => {
  const p = await outing();
  const gone = await outing(6);
  await sql("update practices set cancelled = true where id = $1", [gone]);
  await refused(/isn't on any more/, () => copy([p, gone]));
  eq(await count("practices"), 2);
  await sql("update practices set cancelled = false, starts_at = now() - interval '8 days', ends_at = now() - interval '7 days 22 hours' where id = $1", [gone]);
  await refused(/new time has passed/, () => copy([p, gone]));
  eq(await count("practices"), 2);
});
await test("an erg session that now asks is refused by its old list", async () => {
  const w = await saveErg(null, { date: dayOf(5) });
  await refused(/has changed/, () => copy([], [w]));
});
await test("the same session listed twice is copied once", async () => {
  const p = await outing();
  eq(await copy([p, p]), 1);
});

// MARK: - Move

await test("moving a session takes its boats and crews, clears answers, and alerts once", async () => {
  const p = await outing();
  const ws = (await one("select id from water_sessions where practice_id = $1", [p])).id;
  await sql(`insert into water_sessions (club_id, practice_id, title, starts_at, ends_at) values ($1,$2,'Later crew',$3,$4)`, [CLUB, p, at(5, 9), at(5, 10)]);
  await call(COACH, "save_session_boat(null, $1::uuid, 'Double', '2x', 'stroke', null, $2::jsonb, false, null)", [ws, JSON.stringify([{ seat: 1, user: JACK }])]);
  await respond(JACK, p, "going");
  const was = await local(p);
  await move(p, dayOf(7));
  eq(await local(p), `${dayOf(7)}${was.slice(10)}`);
  eq((await sql("select starts_at s from water_sessions where practice_id = $1 order by starts_at", [p])).map((r) => r.s.toISOString().slice(0, 10)), [dayOf(7), dayOf(7)]);
  eq([await answerOf(p, JACK), await count("session_boat_seats"), await alerts("practice_changed")], [undefined, 1, 3]);
});
await test("moving one of a series leaves the rest; moving the rest moves them all by as many days", async () => {
  const p = await outing(5, { until: dayOf(19) });
  const ids = (await sql("select id from practices order by starts_at")).map((r) => r.id);
  const days = async () => (await Promise.all(ids.map((id) => local(id)))).map((t) => t.slice(0, 10));
  await move(p, dayOf(6));
  eq(await days(), [dayOf(6), dayOf(12), dayOf(19)]);
  await move(ids[1], dayOf(13), true);
  eq(await days(), [dayOf(6), dayOf(13), dayOf(20)]);
  eq(await alerts("practice_changed"), 6);
});
await test("moving the rest of a series tells everyone in it once, whichever of them they're in", async () => {
  const p = await outing(5, { squads: [SENIORS] });
  await repeat(p, dayOf(5 + 14));
  const [, later] = await sql("select id from practices where series_id = (select series_id from practices where id = $1) order by starts_at", [p]);
  await sql("update practice_squads set squad_id = $1 where practice_id = $2", [NOVICES, later.id]);
  await sql("delete from notifications");
  await move(p, dayOf(6), true);
  const told = await sql("select recipient_id, count(*)::int n from notifications where kind = 'practice_changed' group by 1");
  eq(told.every((t) => t.n === 1), true);
  eq(told.some((t) => t.recipient_id === TOM) && told.some((t) => t.recipient_id === JACK), true);
});
await test("copying an outing takes each crew's own time and plan", async () => {
  const p = await outing();
  await sql(`insert into water_sessions (club_id, practice_id, title, starts_at, ends_at, plan, created_by)
    select club_id, id, 'Second wave', starts_at + interval '1 hour', ends_at + interval '1 hour', 'Starts', $2 from practices where id = $1`, [p, COACH]);
  const before = await count("water_sessions");
  await copy([p]);
  eq(await count("water_sessions"), before + 2);
  const wave = await one("select w.plan, (w.starts_at - pr.starts_at)::text gap from water_sessions w join practices pr on pr.id = w.practice_id where w.title = 'Second wave' and w.practice_id <> $1", [p]);
  eq(wave, { plan: "Starts", gap: "01:00:00" });
});
await test("an erg session that asks is copied in its own time zone", async () => {
  const p = await saveErg(null, { ask: true, date: dayOf(5) });
  const id = (await one("select practice_id from coach_workouts where practice_id is not null order by created_at desc limit 1")).practice_id;
  await call(COACH, "copy_sessions_to_next_week($1::uuid[], $2::uuid[], $3)", [[id], [], "America/New_York"]);
  const two = await sql("select to_char(pr.starts_at at time zone w.time_zone, 'HH24:MI') t, to_char(w.start_time, 'HH24:MI') s from practices pr join coach_workouts w on w.practice_id = pr.id");
  eq(two.every((x) => x.t === x.s), true);
});
await test("a session that asks moves its erg session; one that doesn't moves alone", async () => {
  const w = await saveErg(null, { date: dayOf(5) });
  const p = (await one("select practice_id p from coach_workouts where id = $1", [w])).p;
  await move(p, dayOf(7));
  const dateOf = async (id) => (await one("select workout_date::text d from coach_workouts where id = $1", [id])).d;
  eq(await dateOf(w), dayOf(7));
  const quiet = await quietErg(5);
  await sql("insert into notifications (recipient_id, actor_id, kind, club_id, workout_id) values ($1, $2, 'workout_reminder', $3, $4)", [JACK, COACH, CLUB, quiet]);
  await call(COACH, "move_workout($1, $2::date)", [quiet, dayOf(6)]);
  // The reminder goes out again for the new day.
  eq(await sql("select 1 from notifications where workout_id = $1", [quiet]), []);
  eq(await dateOf(quiet), dayOf(6));
  await refused(/Open it again/, () => call(COACH, "move_workout($1, $2::date)", [w, dayOf(8)]));
});
await test("no moving one with a register, into the past, or to the same day", async () => {
  const p = await outing();
  await refused(/another day/, () => move(p, dayOf(5)));
  await refused(/has passed/, () => move(p, dayOf(-2)));
  await sql("insert into attendance_marks (practice_id, user_id, mark) values ($1, $2, 'present')", [p, JACK]);
  await refused(/can't move/, () => move(p, dayOf(6)));
});
await test("a register later in the series stops the whole move", async () => {
  const p = await outing(5, { until: dayOf(12) });
  const later = (await sql("select id from practices order by starts_at"))[1].id;
  await sql("insert into attendance_marks (practice_id, user_id, mark) values ($1, $2, 'present')", [later, JACK]);
  await refused(/can't move/, () => move(p, dayOf(6), true));
  eq((await local(p)).slice(0, 10), dayOf(5));
});

// MARK: - Every week

await test("every week makes the weeks after it, with the plan, as one series, and alerts nobody", async () => {
  const p = await outing(5, { squads: [SENIORS] });
  await respond(JACK, p, "going");
  eq(await repeat(p, dayOf(20)), 2);
  const all = await sql("select id, series_id from practices order by starts_at");
  eq([all.length, new Set(all.map((r) => r.series_id)).size, all[0].series_id !== null], [3, 1, true]);
  eq((await sql("select plan from water_sessions")).map((r) => r.plan), ["Steady", "Steady", "Steady"]);
  eq([(await answerOf(p, JACK)).answer, await count("attendance_responses"), await alerts()], ["going", 1, 0]);
  await refused(/already repeats/, () => repeat(p, dayOf(40)));
});
await test("every week needs a week to make, and not an erg session", async () => {
  const p = await outing();
  await refused(/at least a week/, () => repeat(p, dayOf(8)));
  await refused(/at least a week/, () => repeat(p, null));
  const w = await saveErg(null, { date: dayOf(5) });
  const erg = (await one("select practice_id p from coach_workouts where id = $1", [w])).p;
  await refused(/erg session can't/, () => repeat(erg, dayOf(30)));
});

// MARK: - Who may

await test("only the club's coaches copy, move or repeat", async () => {
  const p = await outing();
  const w = await quietErg(5);
  for (const who of [JACK, OTHER_COACH]) {
    await refused(/coaches|isn't on any more/, () => copy([p], [], who));
    await refused(/coaches/, () => move(p, dayOf(6), false, who));
    await refused(/coaches/, () => call(who, "move_workout($1, $2::date)", [w, dayOf(6)]));
    await refused(/coaches/, () => repeat(p, dayOf(20), who));
  }
});
await test("the helpers can't be called from outside", async () => {
  const p = await outing();
  await refused(/permission denied/, () => call(COACH, "copy_practice($1, 7, null, 'Europe/London')", [p]));
  await refused(/permission denied/, () => call(COACH, "copy_workout($1, 7)", [p]));
});

finish();
