# Task 5.2 report: Members and squads

## Built
- `rules/clubRole.ts` (+ `clubRole.test.ts`): ClubRole ported with all six `ClubRoleTests` cases under the same names
  (rolesRankInOrder, adminsManageMembersButNotRoles, coOwnersChangeRolesBelowThemButNeverMakeCoOwners,
  onlyTheOwnerMakesCoOwners, removalOnlyBelowYou, databaseValuesDecode), plus two extras.
- `clubService.ts` extended: members, join requests, invitations, my role, the nine member RPCs, invite code (`p_new`),
  invite message, `searchRowers` (port of FollowService.search: name/username or(), names-only fallback, blocks filtered,
  limit 40), squads (load, create_squad, rename, delete, set_squad_members).
- `MembersSection.tsx`, `MemberDialog.tsx`, `InviteRowerDialog.tsx`, `SquadsSection.tsx`, `SquadEditDialog.tsx` (+ tests),
  `shared/useDialog.ts` (focus in/out, Tab trap, Escape, inactive while a question is over it).
- `ClubPage` now Squads, Members, Season; `#squads` scrolls to Squads. `CoachShell` takes `onClubChanged` (CoachGate passes
  `load`), so after Leave club / Delete club the gate reloads and shows the join/create screen.
- Rowers page header: "Squads" link to `/club#squads` (carried from 3.4).
- `SeriesChoice`: focus moves to Cancel on open and returns on close; no empty `<p>` when message is empty.
  `.pe-dialog` scrolls when tall. CSS block "Task 5.2" in tokens.css (tokens only).
- Checklist: "### 5.2 Members and squads" in docs/testing/coach-web-app.md with a keep-or-drop list.

## Rulings and findings
- The iPhone has NO typed confirmation for Delete club (plain alert); mirrored, not added.
- iPhone wins: Hand over is a pick list then "Make X the owner?"; Leave uses the hub's message (Manage club's alert has none).
- Gates: Manage club sections for admin+, Make coach / roles for co-owner+; a plain member or coach sees the member list and
  Leave club only. Squads are shown to every coach; the database (can_manage_squads) refuses non-coaches.
- Newest signatures read from docs/migrations: invite_rower (2026-10-04), delete_club (2026-10-16 calendar, which also
  clears is_coach/club_joined_at), set_club_coach (2026-10-05), squads (2026-10-05).
- No guard (useUnsavedGuard) in the member/squad dialogs: the iPhone has none there.
- Not on the web: opening a member's profile from their name; live realtime (reloads on tab focus instead).

## TDD evidence
Honest note: I wrote the ClubRole port and service before running their tests, so there is no recorded RED for those; the
component tests were written after the components and were green first time apart from one test-setup mistake (a stacked
`mockRejectedValueOnce`) which I fixed in the test.
- `npx vitest run src/coach/club src/coach/rules/clubRole.test.ts`: 7 files in club, 68 tests passed (clubRole 8).
- Full: `npm test` -> 117 files, 1348 tests passed. `npm run build` -> built, only the existing chunk-size warning.

## Self-review
- Stale guards: members load (token + mounted), squads load (token), invite search (cancel flag per query, tested).
- Errors shown under the card whose action failed; edits kept in the squad box on refusal; a second Save after a failed
  member step does not create the squad twice (tested).
- Size: MembersSection.tsx is ~290 lines (one job, the page's members area); could split the ownership/ask list if 5.3 grows it.

## Concerns
- None blocking. Package.resolved shows modified in the worktree from before this task; not committed.

## Fix round 1
- Important 1: members who row link to `/rowers/:id` (id built from the person, no useParams); requesters, invitees and non-rowing
  coaches stay plain text. Checklist: moved to a "Not on the web yet for 5.2" note, link check added to step 1.
- Important 2: `cm-declined` class (error colour) on "Declined the invitation"; test `declinedInvitationsShowInTheErrorColour`.
- Important 3: `SeriesChoice` and `AddTestScoreDialog` now use `useDialog` (trap, Escape on the document, focus back). All 11
  `SeriesChoice` callers' tests stay green (full suite).
- Minor 1: a retry after a failed member step also renames an edited name; Cancel after a half-made squad reloads the list.
- Minor 2: focus falls back to the Members / Squads section when the pressed button is gone or disabled.
- Minor 4: button label "New" (confirm choice stays "New code"). Minor 6: shared `rules/capitalised.ts`, `--cal-faint-opacity`
  token, "the club" in the Copy fallback, co-owner case added (`actionsFollowRoleForACoOwner`).
- Run: `npm test` 117 files, 1354 tests pass; `npm run build` ok.
