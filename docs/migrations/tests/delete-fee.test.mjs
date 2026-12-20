// Tests docs/migrations/2026-12-20-delete-fee.sql: Delete fee, only while nobody has paid. How to run it: README.md beside this file.
import { read, CLUB, COACH, JACK, TOM, OTHER_COACH, OWNER, call, day, db, finish, one, refused, sql, test } from "./harness.mjs";

const MIGRATION = read("docs/migrations/2026-12-20-delete-fee.sql");
await db.exec(MIGRATION);
await db.exec(MIGRATION);

const newFee = async () =>
  call(OWNER, "save_fee($1,$2,$3,$4,$5::date,$6,$7,$8,$9::date,$10::uuid[],$11::jsonb,$12)",
    [null, "Made by mistake", "group", 1000, day(10), null, true, null, null, [], "[]", false]);
const exists = async (fee) => (await one("select count(*)::int n from fees where id = $1", [fee])).n === 1;
const owing = async (fee) => (await one("select count(*)::int n from fee_members where fee_id = $1", [fee])).n;
const setMember = (fee, user, action, amount = null) =>
  call(OWNER, "set_fee_member($1, $2, $3, $4, $5::date, $6)", [fee, user, action, amount, day(-1), "Bank transfer"]);

await test("an admin deletes a fee nobody has paid, with everyone on it and its alerts", async () => {
  const f = await newFee();
  if ((await owing(f)) === 0) throw new Error("expected rowers on the fee");
  await sql("insert into notifications (recipient_id, actor_id, kind, club_id, fee_id) values ($1, $2, 'fee_new', $3, $4)", [JACK, OWNER, CLUB, f]);
  await call(OWNER, "delete_fee($1)", [f]);
  if (await exists(f)) throw new Error("fee still there");
  if ((await owing(f)) !== 0) throw new Error("rows still there");
  if ((await one("select count(*)::int n from notifications where fee_id = $1", [f])).n !== 0) throw new Error("alert still there");
});

await test("waived and declined rows don't stop a delete", async () => {
  const f = await newFee();
  await setMember(f, JACK, "waived");
  await call(OWNER, "delete_fee($1)", [f]);
  if (await exists(f)) throw new Error("fee still there");
});

for (const [what, run] of [
  ["paid", (f) => setMember(f, JACK, "paid")],
  ["part paid", (f) => setMember(f, JACK, "part_paid", 500)],
  ["says they've paid", (f) => call(JACK, "fee_says_paid($1, $2)", [f, "Cash to the treasurer"])],
]) {
  await test(`a fee someone has ${what} can only be closed`, async () => {
    const f = await newFee();
    await run(f);
    await refused(/only be closed/, () => call(OWNER, "delete_fee($1)", [f]));
    if (!(await exists(f))) throw new Error("fee was deleted");
  });
}

await test("only the club's own admins delete a fee", async () => {
  const f = await newFee();
  for (const who of [COACH, JACK, TOM, OTHER_COACH]) await refused(/admins/, () => call(who, "delete_fee($1)", [f]));
  if (!(await exists(f))) throw new Error("fee was deleted");
});

finish();
