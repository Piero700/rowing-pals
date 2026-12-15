# Web Phase 2, Part 1: the database. Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** One additive, re-runnable SQL file that gives the coach web app what Parts 2 to 7 need, without changing the iPhone's code.

**Architecture:** The iPhone writes through functions, so its functions are redefined in place with the same signatures and call small
internal helpers that keep a practice, its water sessions and its erg session together. No triggers do that work, so nothing recurses.

**Tech Stack:** Postgres (Supabase), tested on PGlite with `docs/production/production-setup.sql` loaded.

**Spec:** `docs/superpowers/specs/2026-12-15-web-review-phase-2-design.md`, Part 1. Parts 2 to 7 each get their own plan when reached.

## Global Constraints

- Safe to run twice. Staging only, by the user. Every signature the iPhone calls keeps working.
- Coaches write only through functions that check `is_club_coach`; helpers are revoked from `authenticated`.
- No alert for anything converted, and none when Ask is switched off.
- A newer test time is the current one even if slower; the faster one stays the PB.

## Review Focus

- A water session saved by the iPhone with an 80 character title: it saves.
- Two water sessions at one time: one outing, and deleting the second leaves the first's outing alone.
- A coach corrects a mistyped test time: the typo is not left as the PB.
- A sign-up best typed by the rower on the same day as a slower coach's test: the rower's time is kept.
- A coach who rows reads `rower_notes`: nothing about themselves.

### Task 1: The SQL

**Files:** Create `docs/migrations/2026-12-15-web-phase-2.sql`; modify `scripts/build-production-sql.sh` (`MIGRATIONS`); regenerate
`docs/production/production-setup.sql`.

**Interfaces (what Parts 2 to 7 call):**
- `save_outing(p_practice uuid, p_rest_of_series bool, p_title text, p_place text, p_meet_at text, p_plan text, p_starts_at, p_ends_at timestamptz, p_squads uuid[], p_repeat_until date, p_remind bool, p_time_zone text) returns uuid`
- `save_erg_session(p_workout uuid, p_title text, p_date date, p_start_time time, p_description, p_zone, p_test_key text, p_pieces jsonb, p_audience text, p_squads, p_rowers uuid[], p_ask bool, p_minutes int, p_place text, p_remind bool, p_time_zone text) returns uuid`
- `coach_respond_practice(p_practice, p_user uuid, p_answer, p_reason text)`, `log_reminder(p_practice uuid, p_users uuid[])`
- `set_follow_up_done(p_club uuid, p_item_key, p_facts text, p_done bool)`
- `save_session_note(p_practice uuid, p_text text, p_base timestamptz) returns jsonb {saved, text, updated_at}`
- `add_rower_note(p_rower uuid, p_text text, p_practice, p_workout uuid) returns uuid`, `update_rower_note(p_note uuid, p_text text)`, `delete_rower_note(p_note uuid)`
- `record_test_times(p_workout uuid, p_rows jsonb) returns jsonb [{user_id, is_pb, is_current}]`, rows `{user_id, distance_m, time_ms}`
- `post_announcement(..., p_squads uuid[])`, `update_announcement(..., p_squads uuid[])`

- [x] Write the SQL. Run the tests below; each fails until its section exists.

### Task 2: The tests

**Files:** Create `docs/migrations/tests/web-phase-2.test.mjs` and its `README.md` (how to run it outside the repo's packages).

- [x] One named check per rule in the spec's Part 1 and "Checks", and per Review Focus line. The file is applied twice before they run.
- [x] Run: `node web-phase-2.test.mjs`. Expected: every line `ok`, exit 0.

### Task 3: The user's steps

**Files:** Create `docs/testing/web-review-phase-2.md`, section 1: look at what will be converted, run the file, check it ran.

- [x] Commit, merge.
