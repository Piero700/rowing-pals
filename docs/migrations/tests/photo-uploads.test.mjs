// Tests who may upload, see and delete photos, as a new production project is set up. How to run it: README.md beside this file.
import { COACH, JACK, TOM, as, eq, finish, refused, sql, test, uid } from "./harness.mjs";

const photo = (user, name = "row.jpg") => `${user}/${name}`;
const upload = (who, bucket, path) => as(who, "insert into storage.objects (bucket_id, name) values ($1, $2)", [bucket, path]);
const DENIED = /row-level security/;

for (const bucket of ["monitors", "selfies", "avatars"]) {
  await test(`a rower uploads to their own ${bucket} folder`, async () => {
    await upload(JACK, bucket, photo(JACK));
    eq((await sql("select name from storage.objects where bucket_id = $1", [bucket])).length, 1);
  });
  await test(`nobody uploads to someone else's ${bucket} folder`, async () => {
    await refused(DENIED, () => upload(TOM, bucket, photo(JACK)));
    await refused(DENIED, () => upload(COACH, bucket, photo(JACK)));
  });
  await test(`a rower deletes only their own ${bucket} photos`, async () => {
    await upload(JACK, bucket, photo(JACK));
    await as(TOM, "delete from storage.objects where bucket_id = $1", [bucket]);
    eq((await sql("select 1 from storage.objects")).length, 1, "after someone else's delete");
    await as(JACK, "delete from storage.objects where bucket_id = $1", [bucket]);
    eq((await sql("select 1 from storage.objects")).length, 0, "after their own delete");
  });
}
await test("no other bucket takes uploads", () => refused(DENIED, () => upload(JACK, "elsewhere", photo(JACK))));
await test("every signed-in person needs a folder of their own", () => refused(DENIED, () => upload(uid(77), "monitors", "row.jpg")));

finish();
