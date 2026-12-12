# Erg photos and rowing in turns — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make logging from several monitor photos work properly: pick many at once, see and enlarge every photo, join screens of one workout, show interval reps as a table on the feed. Then let one rower post a workout done in turns on one erg as a separate post for each person.

**Architecture:** Part 1 changes only the Capture feature, the Feed cards and two new `segments` columns. A joined screen keeps its photo (`DraftSegment.photos`), joining covers continuous pieces as well as intervals, and the reps (with their rates) are stored and drawn as a table. Part 2 adds a **Rowed in turns** section to Review session. A pure `TurnRules` hands the pieces out in rotation, and the poster can move any piece to someone else. One `security definer` function, `post_turns_session`, writes every rower's session in one transaction. A second one, `correct_turns_session`, lets a rower fix their splits afterwards. The shared monitor photos stay in the poster's folder, and the photo read policy lets anyone who can see a session that points at a photo read it.

**Tech Stack:** SwiftUI (iOS current, Liquid Glass), `@Observable`, Supabase Postgres (`plpgsql` functions, RLS), Vision OCR (unchanged), XCTest.

**Spec:** this conversation's requirements, recorded as decisions **111** (erg photos) and **112** (rowing in turns) in `docs/design/v2-decisions.md` by Task 1. The user's answers, 2026-11-26: turns are **strict rotation, then adjust**; posts **go live straight away and can be edited**; partners are **clubmates + people you follow**; **one erg in turns only** (not several ergs side by side).

## Global Constraints

- Work on a new branch `t49-erg-photos-turns` cut from `main`, not from `t48-whatsapp-web` (every push to t48 deploys rowingpals.com).
- Never hand-edit `Rowing Pals.xcodeproj/project.pbxproj`; new Swift files go in the synchronised folders.
- Every colour, size and spacing value comes from `DesignSystem/Tokens.swift`; add tokens there, never literals in a view.
- Every numeral uses `.tabularNumerals()` / `.monospacedDigit()`.
- Vocabulary: **split** (`split_ms`), **rate**, **piece**, **segment**, **session**, **erg**. A rep is one interval of an interval piece. UI copy is UK English ("metres").
- Durations are `Int` milliseconds, distances whole metres, days the user's local calendar day.
- `@Observable`, async/await, one type per file, no force-unwraps outside tests.
- Screens are built from small `View` structs (`ScreenStackDepthTests` fails past 700 KB of stack).
- Every new screen is pushed through `RouteHost` or presented with `edgeSwipeToDismiss()`, so it swipes back from the left edge.
- Grouped rows (decisions 97, 99) for any new list or form: `DesignSystem/GroupedForm.swift`, `Tokens.Grouped`. No gradients. Helper text uses `.guidance()`.
- Every new migration goes in `docs/migrations/`, is added to `MIGRATIONS` in `scripts/build-production-sql.sh`, and is run on **staging** only.
- Feed cards use `Tokens.Feed` corners; nowhere else does.
- Interval rep tables match the coach notepad Scores table (`NotepadScoresCard`) in type, row height and lines.

## Review Focus

1. **Photos picked out of order** (screen 2 before screen 1, or the same screen twice): the reps must come out in workout order with no duplicates. `NotepadRules.join` already orders by row number; Task 3 adds tests for reversed and repeated screens.
2. **A total misread on one screen**, so automatic joining fails: the rower needs a manual **Same workout as the piece above**, and joining must keep both photos. Covered in Task 3.
3. **A number of pieces that doesn't divide by the number of rowers** (7 reps, 3 rowers): the rotation gives 3/2/2, and nobody gets a post with no pieces. A rower left with none is not posted for. Covered in Task 6.
4. **A tagged rower who can't be posted for** (left the club, unfollowed, blocked, deleted): the whole post fails with a named reason, rather than half the posts being written. Covered in Task 8 (the function runs in one transaction).
5. **The poster deleting their own post or account** while others' posts still use the photos: `delete_session` must not return photo paths that other sessions still point at. The numbers on the other posts stay even if the photos go when an account is deleted. Covered in Task 8.

---

### Task 1: Decisions, design notes and branch

**Files:**
- Modify: `docs/design/v2-decisions.md` (add rows 111 and 112 after 110)
- Modify: `CLAUDE.md` (Current focus: one paragraph for this branch)

- [ ] **Step 1:** `git switch main && git switch -c t49-erg-photos-turns`.
- [ ] **Step 2:** Add **111 — Erg photos** to the decisions table. Several library photos at once from Log. Tap any photo on Review to enlarge it (pinch to zoom, swipe between photos). Every monitor photo stays visible, including a screen joined onto a piece. A piece's photos scroll sideways. Next screens of one workout join for continuous pieces as well as intervals. **Same workout as the piece above** joins by hand. An interval post shows its reps as a table on the feed card and on the post, laid out like the coach's Scores table.
- [ ] **Step 3:** Add **112 — Rowing in turns** to the decisions table. Switch on **Rowed in turns** on Review session, then pick partners (clubmates and people you follow). Put the rowers in order with the poster among them. Pieces go round in that order, and any piece can be moved to someone else. Post writes one session per rower who has at least one piece, live straight away. Each rower gets a notification and can **Check your splits** to correct their reps or remove one. Only the poster's post carries the caption, coach workout link, erg event and RPE. Others' posts get the poster's zone, are visible to Everyone, and rank on leaderboards when the poster's photo was live. One erg in turns only.
- [ ] **Step 4:** Commit: `git add docs/design/v2-decisions.md CLAUDE.md && git commit -m "Docs: decisions 111 (erg photos) and 112 (rowing in turns)"`.

---

### Task 2: Several photos from Log's library button

**Files:**
- Modify: `Rowing Pals/Features/Capture/CaptureView.swift` (`libraryItem` → `libraryItems: [PhotosPickerItem]`, `LibraryStart.jpeg` → `jpegs: [Data]`, `startFromLibrary`)
- Modify: `Rowing Pals/Features/Capture/ReviewSheetView.swift` (`initialMonitorPhoto: Data?` → `initialMonitorPhotos: [Data]`)
- Modify: every caller of `ReviewSheetView(` (`grep -rn "ReviewSheetView(" "Rowing Pals"`)
- Test: `Rowing PalsTests/ReviewSessionTests.swift`

**Interfaces:**
- Produces: `ReviewSheetView.init(selfieJPEG: Data?, isLiveCapture: Bool, initialMonitorPhotos: [Data], linkedWorkout: CoachWorkout? = nil, onPosted: @escaping () -> Void)`, and `ReviewSheetViewModel.addInitialPhotos(_ jpegs: [Data]) async`. The first photo is read with `addSegment(from:)` (so it is a piece even if it doesn't look like a monitor), the rest with `addPhoto(_:)`.

- [ ] **Step 1: Failing test** `testInitialPhotosBecomePiecesInOrder`: give `addInitialPhotos` two `ParsedMonitorFields` stubs through a new test seam, `ReviewSheetViewModel.fieldReader: (Data) async -> ParsedMonitorFields` (default `extractFields`). The stubs are continuous 2,000 m / 7:00.0 and 1,000 m / 3:30.0. Assert `segments.map(\.distanceM) == [2000, 1000]` and `segments.map(\.label) == [.main, .extra]`.
- [ ] **Step 2:** Run `xcodebuild test -scheme "Rowing Pals" -destination 'platform=iOS Simulator,name=iPhone 17' -only-testing:"Rowing PalsTests/ReviewSessionTests"`. Expected: FAIL (no `addInitialPhotos`).
- [ ] **Step 3:** Add `fieldReader` and `addInitialPhotos`. In `CaptureView`, use `PhotosPicker(selection: $libraryItems, maxSelectionCount: 10, matching: .images)`. Load and downscale every item (same `PhotoDownscaler` call), then push one `LibraryStart(jpegs:)`. The `startsBlank` argument becomes `initialMonitorPhotos.isEmpty`.
- [ ] **Step 4:** Rerun the tests. Expected: PASS. Build for the simulator.
- [ ] **Step 5:** Commit `"Log: choose several photos from the library at once"`.

---

### Task 3: Joined screens keep their photo; continuous pieces join too; join by hand

**Files:**
- Modify: `Rowing Pals/Features/Capture/DraftSegment.swift`
- Modify: `Rowing Pals/Features/Capture/ReviewSheetViewModel.swift` (`joinNextScreen`, `extractFields`, `post()` uploads)
- Modify: `Rowing Pals/Core/Services/StorageService.swift`
- Create: `docs/migrations/2026-11-26-erg-photos.sql`
- Modify: `scripts/build-production-sql.sh` (`MIGRATIONS`)
- Test: `Rowing PalsTests/ReviewSessionTests.swift`, `Rowing PalsTests/NotepadRulesTests.swift`

**Interfaces:**
- Produces on `DraftSegment`:
  - `var photos: [Data]` replaces `photoJPEG`. Keep `var photoJPEG: Data? { photos.first }` so existing readers still compile, and `isManual` becomes `photos.isEmpty`.
  - `var splitRows: [MonitorRow]` holds a continuous piece's rows as read, so they can be joined. `splitRowsMs` becomes computed from them: `splitRows.compactMap(\.splitMs)`, or nil when that is empty.
  - `var postedRepRates: [Int]`: each posted rep's rate, `0` where unread, in the same order as `postedReps`.
- Produces on `ReviewSheetViewModel`:
  - `func joinNextScreen(_ fields: ParsedMonitorFields, photo: Data) -> Bool` now matches intervals **and** continuous pieces on the same `readTimeMs` and `readDistanceM`. It joins rows with `NotepadRules.join`, and **appends `photo` to `photos`**.
  - `func joinWithPrevious(_ id: DraftSegment.ID)`: the manual join. It moves this segment's photos and rows onto the segment above and removes this one. It is a no-op for the first segment or a manual one.
  - `StorageService.uploadSegmentScreen(_ data: Data, userId: UUID, sessionId: UUID, position: Int, screen: Int) async throws -> String` uploads to `<user>/<session>/<position>-<screen>.jpg`, where `screen` ≥ 1.
- Migration adds `segments.screen_photo_paths text[]` (nullable; the next screens' photos) and `segments.rep_rates int[]` (nullable).

- [ ] **Step 1: Failing tests:**
  - `testNextScreenOfIntervalKeepsItsPhoto`: two interval screens with the same total, reps 1–4 and 4–8. Expect one segment, 8 reps, and `photos.count == 2`.
  - `testNextScreenOfContinuousPieceJoinsSplitRows`: a 5,000 m piece, rows 1–6 then 6–10. Expect one segment and `splitRowsMs?.count == 10`.
  - `testScreensPickedInReverseOrderStillJoinInOrder`: rows 5–8 first, then 1–4. Expect the reps ordered by `number` 1…8.
  - `testSameScreenTwiceAddsNoReps`: expect 4 reps and `photos.count == 2`.
  - `testJoinWithPreviousMovesPhotosAndRows`: two segments, then `joinWithPrevious(second.id)`. Expect `segments.count == 1` and `photos.count == 2`.
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Implement the interfaces above. `extractFields` keeps the raw `table` rows for continuous pieces (`fields.splitRows`, a new `ParsedMonitorFields` property next to `splitRowsMs`). `post()` uploads `photos[0]` as today, uploads `photos[1...]` with `uploadSegmentScreen`, and writes `screen_photo_paths` and `rep_rates` on `NewSegment`. Both are omitted when nil, as the other optional columns are. Image moderation checks every photo in `photos`.
- [ ] **Step 4:** Write the migration (`alter table segments add column if not exists …` for both columns). Add it to `MIGRATIONS` and run it on staging in the SQL editor. Write the click-by-click steps for the user to follow.
- [ ] **Step 5:** Rerun the tests. Expected: PASS. Run `scripts/build-production-sql.sh`. Expected: it rebuilds `docs/production/production-setup.sql` without errors.
- [ ] **Step 6:** Commit `"Review: joined screens keep their photo; continuous pieces join; join by hand"`.

---

### Task 4: Review — every photo visible, scrolling, tap to enlarge

**Files:**
- Create: `Rowing Pals/DesignSystem/PhotoViewer.swift` (full-screen pager: pinch to zoom, double-tap to zoom, swipe between photos, ✕ top right, left-edge swipe to dismiss via `edgeSwipeToDismiss()`)
- Create: `Rowing Pals/Features/Capture/SegmentPhotoStrip.swift` (a piece's photos, sideways-scrolling 64 pt thumbnails, tap opens `PhotoViewer` at that photo)
- Modify: `Rowing Pals/Features/Capture/SegmentRowView.swift` (`thumbnail` → `SegmentPhotoStrip`; the row's menu gains **Same workout as the piece above** when `onJoinPrevious != nil`)
- Modify: `Rowing Pals/Features/Capture/ReviewGalleryThumbnail.swift` (tap opens `PhotoViewer`; press and hold stays "Read as monitor photo")
- Modify: `Rowing Pals/Features/Capture/ReviewSheetView.swift` (pass `onJoinPrevious` for every segment but the first photographed one)
- Modify: `Rowing Pals/DesignSystem/Tokens.swift` (`Tokens.Size.segmentThumb = 64`, viewer max zoom `Tokens.Size.photoMaxZoom = 4`)

**Interfaces:**
- Produces: `struct PhotoViewer: View { init(images: [UIImage], startIndex: Int) }`, presented with `.fullScreenCover`. A separate `struct PhotoViewerPage: View` holds one zoomable page.

- [ ] **Step 1:** Build the views. A piece with one photo shows one full-width thumbnail, as now. With two or more, the thumbnails sit at 3:4 width and the strip scrolls sideways. A count badge ("2 photos") uses `Typography.statLabel` and `.tabularNumerals()`.
- [ ] **Step 2:** Build, run on the simulator and screenshot Review with a three-screen interval piece and one gallery photo. Then tap a thumbnail, swipe to the second photo, pinch to zoom, and screenshot again. Compare against v3 §Review in `docs/design/v3/RP Screen.dc.html` and list what differs. The viewer is new, so say so.
- [ ] **Step 3:** Run all tests (`ScreenStackDepthTests` included). Expected: PASS.
- [ ] **Step 4:** Commit `"Review: every photo shows, scrolls sideways and opens full screen"`.

---

### Task 5: Interval reps as a table on the feed and on the post

**Files:**
- Create: `Rowing Pals/Features/Feed/RepTableView.swift` (columns **#**, **Time**, **Metres**, **/500m**, **Rate**; one row per rep; the fastest split in `Accent.records`; type and row height from `NotepadScoresCard`)
- Modify: `Rowing Pals/Features/Feed/FeedPost.swift` (`Segment` gains `isInterval: Bool?`, `repTimesMs: [Int]?`, `repDistancesM: [Int]?`, `repRates: [Int]?`; computed `reps: [FeedRep]`)
- Create: `Rowing Pals/Features/Feed/FeedRep.swift` (`struct FeedRep: Identifiable { let number: Int; let timeMs: Int; let distanceM: Int; let splitMs: Int; let rate: Int? }`)
- Modify: `Rowing Pals/Features/Feed/FeedViewModel.swift:21` and `PostDetailViewModel` select (add `is_interval, rep_times_ms, rep_distances_m, rep_rates`)
- Modify: `Rowing Pals/Features/Feed/FeedCardView.swift` (under `workoutLink`, the lead piece's table when it is an interval, up to `Tokens.Feed.maxRepRows = 8` rows then a `CardLinkRow` "All 12 reps" that opens the post)
- Modify: `Rowing Pals/Features/Feed/PostDetailView.swift` (each interval piece shows its full table)
- Test: `Rowing PalsTests/FeedRepTests.swift`

**Interfaces:**
- Produces: `FeedPost.Segment.reps: [FeedRep]`. `splitMs` is worked out as `timeMs * 500 / distanceM`, rounded, and the rep is left out when either value is ≤ 0. `rate` is nil when `repRates` is missing (posted before the migration) or the value is 0.

- [ ] **Step 1: Failing tests:**
  - `testRepsZipTimesDistancesAndRates`: times `[105_000, 106_000]`, metres `[500, 500]`, rates `[30, 31]`. Expect splits `[105_000, 106_000]` and numbers `[1, 2]`.
  - `testRepsWithoutRatesShowNoRate`: `repRates = nil`. Expect every `rate == nil`.
  - `testContinuousPieceHasNoReps`: expect an empty array.
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Implement the model, then the views.
- [ ] **Step 4:** Tests pass. Then build, run and screenshot a feed card for a 6 × 500 m post and for a 12 × 250 m post (8 rows and the link), plus the post page. Compare with `NotepadScoresCard` and report what differs.
- [ ] **Step 5:** Commit `"Feed: interval reps as a table, as on the coach's Scores"`.

---

### Task 6: TurnRules — handing out pieces in rotation

**Files:**
- Create: `Rowing Pals/Core/Models/TurnPiece.swift`
- Create: `Rowing Pals/Core/Services/TurnRules.swift`
- Test: `Rowing PalsTests/TurnRulesTests.swift`

**Interfaces:**
- Produces:
  - `nonisolated struct TurnPiece: Equatable, Identifiable { let id: Int /* position in the workout, 0-based */; let distanceM: Int; let timeMs: Int; let rate: Int?; let segmentId: UUID; let repIndex: Int? /* nil for a continuous piece */ }`
  - `enum TurnRules`:
    - `static func pieces(in segments: [DraftSegment]) -> [TurnPiece]`: every posted rep of each interval segment, and each continuous segment as one piece, in segment order. Warm-up and cool-down segments are left out.
    - `static func rotation(pieceCount: Int, rowers: [UUID]) -> [UUID]`: the owner of each piece, `rowers[i % rowers.count]`.
    - `static func byRower(_ pieces: [TurnPiece], owners: [UUID]) -> [UUID: [TurnPiece]]`: rowers with no piece are left out.

- [ ] **Step 1: Failing tests:**
  - `testRotationGoesRoundInOrder`: 6 pieces, rowers `[a, me, c]` → `[a, me, c, a, me, c]`.
  - `testUnevenCountGivesFirstRowersOneMore`: 7 pieces, 3 rowers → counts `a: 3, me: 2, c: 2`.
  - `testMoreRowersThanPiecesLeavesSomeOut`: 2 pieces, 3 rowers → `byRower` has 2 keys.
  - `testPiecesSkipWarmupAndCooldown`: a warm-up, an 8-rep main and a cool-down → 8 pieces, ids `0…7`.
  - `testContinuousSegmentsAreOnePieceEach`: three continuous 2,000 m `.extra` segments → 3 pieces with `repIndex == nil`.
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run them. Expected: PASS.
- [ ] **Step 5:** Commit `"TurnRules: hand out a workout's pieces in rotation"`.

---

### Task 7: Review — the Rowed in turns section

**Files:**
- Create: `Rowing Pals/Features/Capture/ReviewTurnsSection.swift` (the switch, the rowers in order, the pieces list)
- Create: `Rowing Pals/Features/Capture/TurnRowersSheet.swift` (pick partners, then drag into order; the poster is in the list as "You". Built like `ErgOrderSheet`, as grouped rows.)
- Create: `Rowing Pals/Features/Capture/TurnPieceRow.swift` (one row: piece number, time, metres, split, and the rower's name as a menu to move it)
- Create: `Rowing Pals/Features/Capture/TurnPartner.swift` (`struct TurnPartner: Identifiable, Hashable { let id: UUID; let displayName: String }`)
- Modify: `Rowing Pals/Core/Services/TagService.swift` (`static func turnPartners() async throws -> [TurnPartner]`: clubmates who row plus people the viewer follows, deduplicated, the viewer left out, sorted by name)
- Modify: `Rowing Pals/Features/Capture/ReviewSheetViewModel.swift`
- Modify: `Rowing Pals/Features/Capture/ReviewSheetView.swift` (section after "Trained with", shown only when `!isManual && TurnRules.pieces(in: segments).count >= 2`)
- Test: `Rowing PalsTests/ReviewSessionTests.swift`

**Interfaces:**
- Consumes: `TurnRules` (Task 6).
- Produces on `ReviewSheetViewModel`:
  - `var rowsInTurns = false`
  - `var turnRowers: [UUID]`, in order. It always contains the poster's id once switched on; the poster starts first, and it is reorderable.
  - `private(set) var turnOwners: [UUID]`, recomputed from `TurnRules.rotation` whenever `turnRowers` or the pieces change. A moved piece is kept in `turnOverrides: [Int: UUID]`, keyed by `TurnPiece.id`, and survives a reorder.
  - `func moveTurnPiece(_ pieceId: Int, to rower: UUID)`
  - `var turnsProblem: String?` returns "Pick at least one person you rowed with." until 2+ rowers, and is nil otherwise. `postBlocker` checks it when `rowsInTurns`.
  - While `rowsInTurns` is on, `taggedIds` are the other rowers, so every post also shows who was there.

- [ ] **Step 1: Failing tests:**
  - `testTurnsStartWithPosterFirst`: switching on gives `turnRowers == [poster]` and `turnsProblem != nil`.
  - `testMovedPieceSurvivesReorder`: 6 pieces and `[me, a, c]`. Move piece 2 to `a`, reorder to `[a, me, c]`. Expect `turnOwners[2] == a` and the rest in rotation.
  - `testTurnsHiddenForOnePiece`: one continuous segment → the section's visibility flag `showsTurns == false`.
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Implement the view model, then the views. Copy, exactly:
  - The switch reads **Rowed in turns**.
  - The guidance under it reads "Took turns on one erg? Put everyone in the order you went and each person gets their own post with their pieces." (`.guidance()`).
  - The button reads **Choose who rowed**.
  - Each piece row's menu reads **Move to…**.
- [ ] **Step 4:** Tests pass. Build, run and screenshot the section with 3 rowers and an 8-rep piece, before and after moving one piece. Report what differs from the v3 grouped-row look.
- [ ] **Step 5:** Commit `"Review: Rowed in turns — pick who rowed, in order, and move any piece"`.

---

### Task 8: Posting for everyone — `post_turns_session`

**Files:**
- Create: `docs/migrations/2026-11-26-rowing-in-turns.sql`
- Modify: `scripts/build-production-sql.sh` (`MIGRATIONS`)
- Create: `Rowing Pals/Core/Services/TurnsPostService.swift`
- Create: `Rowing Pals/Core/Models/TurnsPostPayload.swift` (`Encodable`, one entry per rower)
- Modify: `Rowing Pals/Features/Capture/ReviewSheetViewModel.swift` (`post()` branches to `postInTurns()` when `rowsInTurns`)
- Test: `Rowing PalsTests/ReviewSessionTests.swift` (payload building), SQL checks on staging

**Interfaces:**
- Migration:
  - `sessions.turns_group uuid null` (shared by every post from one upload) and `sessions.posted_by uuid null references profiles on delete set null` (the poster, on every post in the group).
  - Notifications gain the kind `'turns_post'` (the check constraint is rebuilt with every kind so far, as in `2026-10-…new_workout`).
  - The `read_visible_photos` policy on `storage.objects` adds the case where the object's `name` equals `monitor_photo_path` or is in `screen_photo_paths` of a segment in a session the reader can see (`can_view_user(s.user_id)` and the post's visibility rule).
  - `delete_session` returns only the paths that no other session's segments still point at.
  - `post_turns_session(p jsonb) returns uuid[]`, `security definer`:
    - It checks that `auth.uid()` is one of the rowers.
    - It checks that every other rower is a clubmate who rows, or someone the poster follows, and that neither has blocked the other. Otherwise it raises `'You can't post for <display name>.'`.
    - For each rower it inserts the `sessions` row (`user_id` = rower, `posted_by` = poster, `turns_group`), its one `segments` row, `daily_totals` as `addToDailyTotal` does, `test_results` with `is_new_pb` worked out per rower, the `session_tags` for the other rowers, and a `turns_post` notification to every rower but the poster.
    - Everything happens in one transaction, and it returns the session ids.
- `TurnsPostPayload`: `{ group, photo_verified, is_ranked, zone, session_date, rowers: [{ user_id, is_poster, caption?, rpe?, workout_id?, erg_event_id?, visibility, segment: { id, label, distance_m, time_ms, split_ms, rate, is_interval, rep_times_ms, rep_distances_m, rep_rates, monitor_photo_path, screen_photo_paths }, results: [{ segment_id, distance_key, distance_m, time_ms, split_ms, is_duration_based }] }] }`. It is built by `ReviewSheetViewModel.turnsPayload(posterId:photoPaths:) -> TurnsPostPayload`.
- A rower's segment is labelled `.main`. It is `is_interval` when any of their pieces was a rep. Its totals are the sum of their pieces. Its `rate` is the mean of the read rates (0 when none). Its monitor photo is the first photo of the segment their first piece came from. Its `screen_photo_paths` are every other photo of the segments their pieces came from.
- Results use `AutoRanking.results` on that rower's pieces with `StandardTest.all`. The poster's club tests are added only for rowers in the poster's club.

- [ ] **Step 1: Failing tests:**
  - `testTurnsPayloadSplitsRepsByRower`: 6 × 500 m and `[a, me, c]`. Expect 3 rowers with 2 reps each, `a`'s `rep_times_ms` taken from reps 1 and 4, and only the poster carrying `caption`.
  - `testTurnsPayloadSkipsRowerWithNoPieces`: 2 pieces and 3 rowers → 2 entries.
  - `testTurnsPayloadRanksOnlyWhenLive`: built with `isLiveCapture == false`, expect `is_ranked == false` and every `results` empty.
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Implement the payload and `TurnsPostService.post(_:) async throws -> [UUID]` (`rpc("post_turns_session", params: ["p": payload])`). `postInTurns()` runs the caption and photo moderation as `post()` does, uploads the photos once into the poster's folder, then calls the service.
- [ ] **Step 4:** Write the migration, add it to `MIGRATIONS`, and give the user the click-by-click steps to run it on staging. Then ask for a screenshot of two test accounts' ids before giving SQL checks with the ids filled in (memory: SQL ids first). The checks:
  - A call made as user A for A and B makes two sessions with one group, and B gets a notification.
  - A call that includes a stranger raises an error and writes nothing.
  - `delete_session` by A leaves B's photo paths out of its result.
- [ ] **Step 5:** Tests pass. Build, run, post in turns on the simulator against staging, and screenshot both feeds.
- [ ] **Step 6:** Commit `"Rowing in turns: one upload posts for every rower"`.

---

### Task 9: Check your splits — correcting a post made for you

**Files:**
- Modify: `docs/migrations/2026-11-26-rowing-in-turns.sql` (add `correct_turns_session`; staging re-run)
- Create: `Rowing Pals/Features/Feed/CheckSplitsView.swift` (grouped rows, one per rep: time and metres editable with `DurationTextField` and a number field, split shown, red **Remove rep** row; **Save** top right)
- Create: `Rowing Pals/Features/Feed/CheckSplitsViewModel.swift`
- Modify: `Rowing Pals/Features/Feed/PostDetailView.swift` (your own post with `posted_by` ≠ you: a banner "Posted for you by Sam · **Check your splits**", and the ⋯ bubble gains **Check your splits**)
- Modify: `Rowing Pals/App/` route enum (`AppRoute.checkSplits(sessionId: UUID)`) and the notification tap handler for `turns_post` (opens the post)
- Modify: `supabase/functions/send-push/index.ts` (the `turns_post` text: "Sam posted your erg session. Check your splits.")
- Test: `Rowing PalsTests/CheckSplitsTests.swift`

**Interfaces:**
- `correct_turns_session(p_session uuid, p_rep_times_ms int[], p_rep_distances_m int[], p_rep_rates int[], p_results jsonb) returns void`, `security definer`:
  - Only the session's `user_id` may call it, and only when `posted_by is not null`. It also works on a continuous piece (one-element arrays).
  - It rewrites the segment and session totals and splits, sets `was_edited = true`, and moves `daily_totals` by the change in metres (ranked columns only when `is_ranked` and not private).
  - It replaces the session's `test_results` with `p_results`, re-working out `is_new_pb` against the rower's other results.
  - At least one rep must remain, otherwise it raises `'Keep at least one rep, or delete the post.'`.
- `CheckSplitsViewModel`: `reps: [EditableRep]`, `func remove(_ id)`, `var saveBlocker: String?` ("Every rep needs a time and metres."), `func save() async -> Bool` (builds `p_results` with `AutoRanking.results` on the edited reps).

- [ ] **Step 1: Failing tests:**
  - `testEditingARepRecomputesItsSplit`: 500 m at 1:45.0 changed to 1:44.0 → split 1:44.0.
  - `testCannotSaveWithAnEmptyRep`.
  - `testRemovingAllButOneRepIsAllowedButNotTheLast`.
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Implement the function, the view model and the views. Deploy `send-push` to **staging** only, and give the user the steps.
- [ ] **Step 4:** Tests pass. Build, run as rower B, open the post from the notification, change one rep, save, and screenshot the post and B's leaderboard total before and after.
- [ ] **Step 5:** Commit `"Rowing in turns: Check your splits"`.

---

### Task 10: Help text, checklist, docs

**Files:**
- Modify: `Rowing Pals/Features/Capture/CaptureView.swift` `helpSheet`. Change "Several pieces" to mention choosing several photos and that next screens of one workout join. Add "Rowed in turns" with one sentence on how it works.
- Create: `docs/testing/erg-photos-and-turns.md`: phone checklist, numbered steps. Mark the additions beyond the request: the **Same workout as the piece above** manual join, the fastest-rep colour, the 8-row cap with "All N reps", and the "Posted for you by…" banner.
- Modify: `CLAUDE.md` Current focus, and `docs/design/v2-build-plan.md` status.

- [ ] **Step 1:** Write the above.
- [ ] **Step 2:** Run the full test suite and a simulator build, and report the actual results.
- [ ] **Step 3:** Commit `"Docs: erg photos and rowing in turns checklist"`. Merge into `main` and push, per the standing instruction, once the user has run the phone checklist.

---

## Not included (say if you want them)

- A setting to stop other people posting for you.
- Several people on several ergs at the same time (left out on 2026-11-26).
- Moving a piece to a different rower **after** posting; Check your splits only edits or removes your own reps.
- Editing splits on a post you made yourself (only posts made for you get Check your splits).
