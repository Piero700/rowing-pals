# Migration tests

`web-phase-2.test.mjs` loads `docs/production/production-setup.sql` into a Postgres held in memory (PGlite), runs
`2026-12-15-web-phase-2.sql` then `2026-12-15-attendance-and-crews.sql` and `2026-12-15-boat-changed.sql`, each twice, and checks their rules with made-up people. It never connects to Supabase.

PGlite is not one of the project's packages. Install it in any empty folder outside the repository and run the test from there:

```bash
mkdir -p ~/pglite-tests && cd ~/pglite-tests && npm install @electric-sql/pglite
```

```bash
node "/path/to/Rowing Pals/docs/migrations/tests/web-phase-2.test.mjs"
```

The Phase 3 rules are in `web-phase-3.test.mjs`, run the same way. Both share `harness.mjs`: the in-memory database, a made-up club and the
helpers.

Who may upload, see and delete photos is in `photo-uploads.test.mjs`: it uploads as a signed-in rower.

Every line should start with `ok`, ending with `All passed.`

Delete fee (`2026-12-20-delete-fee.sql`) is in `delete-fee.test.mjs`, run the same way.
