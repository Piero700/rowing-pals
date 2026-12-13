//
//  ReviewSheetViewModel.swift
//  Rowing Pals
//

import Foundation
import Supabase
import UIKit

/// Owns the segment list building up in the review sheet, and the final
/// write to Supabase on Post — one `sessions` row plus one `segments` row
/// per piece, uploaded only now that the user has confirmed the numbers.
///
/// Redesign phase F (docs/design/rowing-pals-redesign-handoff-v2.md §2
/// Screen 05): main-workout label, session type (Training or a test) with
/// validation, an "Include on leaderboards" switch, an extra-photo strip,
/// an always-required stroke-rate confirmation, read-only averages, and
/// manual entry. A manual session has no photos, so it is stored unverified
/// and stays personal: never on leaderboards, never a test result (decision
/// 2026-09-24).
@Observable
final class ReviewSheetViewModel {
    /// An environment photo — one with no erg monitor in it (the crew, the
    /// boathouse). Shown in the post's gallery; no numbers are taken from it.
    /// Keeps whatever the reader found, so "Read as monitor photo" can turn
    /// it into a piece if the automatic guess was wrong.
    struct GalleryPhoto: Identifiable {
        let id = UUID()
        let jpeg: Data
        var fields: ParsedMonitorFields?
        /// Where it's already stored, on a post being edited; nil for a new photo.
        var storedPath: String?
    }

    /// Most environment photos one session can carry — keeps upload size and
    /// storage cost bounded.
    /// How many photos one pick from the photo library may hold.
    static let maxLibraryPhotos = 10
    static let maxGalleryPhotos = 6

    /// The selfie (front camera). Nil for a manual entry or a library photo, and for a live
    /// capture with the selfie switched off (decision 98).
    let selfieJPEG: Data?
    /// True when Log's shutter took the first monitor photo live — with or without a selfie. A
    /// live session's pieces all come from photos; a library or typed one can add typed pieces.
    let isLiveCapture: Bool
    var segments: [DraftSegment] = [] { didSet { refreshTurns() } }
    var galleryPhotos: [GalleryPhoto] = []
    var caption = ""
    /// Erg events a post made now can count for (decision 91), and whether this one does: on unless
    /// turned off, when the main piece is the event's piece.
    private(set) var openEvents: [ErgEvent] = []
    var countsForEvent = true

    /// The open event the main piece matches; manual entries never count (the numbers can't be
    /// checked against a monitor photo), as for tests. A library monitor photo counts.
    /// An interval workout's total never counts for an event: the rests broke it up (user, 2026-12-13).
    var matchingEvent: ErgEvent? {
        guard !isManual, let main = mainSegment, !main.isInterval else { return nil }
        return openEvents.first { $0.accepts(distanceM: main.distanceM, timeMs: main.timeMs) }
    }

    @MainActor
    func loadOpenEvents() async {
        openEvents = await ErgEventService.openForPosting()
    }

    /// The clubmates this session was rowed with (decision 90), in the order they were ticked.
    var taggedIds: [UUID] = []
    /// Who can be tagged: clubmates who row, loaded when the picker first opens.
    private(set) var clubmates: [ClubMember] = []
    private(set) var isLoadingClubmates = false
    /// Who can see this post — a new choice at post time. `.everyone`
    /// (club + followers, not an app-wide public option — see
    /// `PostVisibility`) is the widest of the three, so it's the default.
    var visibility: PostVisibility = .everyone
    /// The training zone (decision 31): the badge on the main split, and the intensity the
    /// Pace Engine predicts from. A test's badge is the test's own label instead.
    var zone: TrainingZone = .ut2
    /// A test is an all-out effort, so choosing one pre-selects AN; the rower can still change it.
    var sessionKind: SessionKind = .training {
        didSet {
            if sessionKind.test != nil && oldValue.test == nil {
                zone = .an
            }
        }
    }
    /// How hard it felt, Borg CR10 0–10. Optional (decision 31).
    var rpe: Int?
    /// The rower's club tests (decision 28), offered after the standard ones.
    var clubTests: [ClubTest] = []
    /// "Include this session in your volume totals" — the leaderboards. Off
    /// still counts the session in your own profile and streak.
    var includeOnLeaderboards = true
    /// The coach's workout this session is for, when "Link this session" was on (decision 39).
    /// Its zone is pre-chosen; on a test day its test is, so a qualifying result goes to the
    /// test's leaderboard like any other (decision 50).
    let linkedWorkout: CoachWorkout?
    var isProcessingPhoto = false
    var isPosting = false
    var postError: String?

    /// Nothing backs the numbers: a typed entry, or a session with any typed piece. A monitor photo
    /// from the library counts like a live one (user, 2026-12-11): it can set a test result and go
    /// on the leaderboards. A live capture is never manual, even before its photo is read
    /// (decision 98 — a live monitor photo without a selfie is not manual).
    var isManual: Bool {
        guard !isLiveCapture else { return false }
        return segments.isEmpty || segments.contains(where: \.isManual)
    }

    var totalDistanceM: Int { segments.reduce(0) { $0 + $1.distanceM } }
    var totalTimeMs: Int { segments.reduce(0) { $0 + $1.timeMs } }

    /// Split (per 500m) over the whole session — recomputed from the segment
    /// totals, not averaged from each segment's own split, so a long slow
    /// warmup and a fast main piece weight correctly.
    var avgSplitMs: Int? {
        guard totalDistanceM > 0 else { return nil }
        return Int(Double(totalTimeMs) / (Double(totalDistanceM) / 500))
    }

    /// Distance-weighted mean stroke rate.
    var avgRate: Double? {
        guard totalDistanceM > 0 else { return nil }
        let weighted = segments.reduce(0.0) { $0 + $1.rate * Double($1.distanceM) }
        return ((weighted / Double(totalDistanceM)) * 10).rounded() / 10
    }

    /// The segment a session type is judged against — the Main one.
    var mainSegment: DraftSegment? { segments.first(where: { $0.label == .main }) }

    /// What the "Session type" dropdown offers: Training, the standard tests, then the rower's
    /// club tests. A manual entry can only be Training: there is no photo to prove a test. A
    /// monitor photo from the library can be a test like a live one.
    var availableKinds: [SessionKind] {
        isManual ? [.training] : SessionKind.allCases + clubTests.map { .test($0.asTest) }
    }

    /// Before the club-tests migration has run, or without a club, there are none.
    @MainActor
    func loadClubTests() async {
        clubTests = (try? await ClubTestService.mine().tests) ?? []
        // A test day's test, once the club's own tests are known (decision 50). A manual entry
        // can't be a test, so it stays Training.
        if !isManual, let key = linkedWorkout?.testKey, sessionKind.test == nil,
           let test = (StandardTest.all + clubTests.map(\.asTest)).first(where: { $0.key == key }) {
            sessionKind = .test(test)
        }
    }

    /// Why the chosen session type can't be posted right now, if it can't.
    var sessionKindProblem: String? {
        guard let test = sessionKind.test else { return nil }
        guard let main = mainSegment else { return "Label one piece as Main to post a \(test.label) test." }
        // The rests broke it up, so its total isn't a test time (user, 2026-12-13).
        if main.isInterval { return "Intervals can't be a \(test.label) test: the rests break it up. Choose Training." }
        return sessionKind.problem(distanceM: main.distanceM, timeMs: main.timeMs)
    }

    /// The first reason Post is unavailable, shown next to the button. Nil
    /// when the session can be posted.
    var postBlocker: String? {
        if segments.isEmpty { return "Add a piece to post." }
        if segments.contains(where: { $0.distanceM <= 0 || $0.timeMs <= 0 }) {
            return "Enter a distance and time for every piece."
        }
        if segments.contains(where: { $0.rate <= 0 }) {
            return "Enter the stroke rate for every piece."
        }
        if rowsInTurns, showsTurns, let turnsProblem { return turnsProblem }
        return sessionKindProblem
    }

    var canPost: Bool { postBlocker == nil && !isPosting }

    /// The standard test the Main segment currently matches, if any — re-read
    /// live off `segments`, so editing a field can make the suggestion
    /// appear, change which distance it names, or disappear again. Only a
    /// suggestion: nothing enters the test rankings until the rower chooses
    /// it.
    /// Never for an interval workout: 10 × 500m is not a 5k (user, 2026-12-13).
    var detectedTest: StandardTest? {
        guard !isManual, let main = mainSegment, !main.isInterval else { return nil }
        return StandardTest.match(distanceM: main.distanceM, timeMs: main.timeMs)
    }

    /// Which test key the user has already answered Yes/No for — so editing
    /// the Main segment into a *different* standard distance re-prompts,
    /// rather than silently keeping a stale decision.
    var decidedTestKey: String?

    /// Whether the highlighted "this looks like a test" suggestion shows.
    var showsTestPrompt: Bool {
        sessionKind == .training && detectedTest != nil && detectedTest?.key != decidedTestKey
    }

    /// A photographed session starts with the selfie; a manual one with a
    /// single blank piece to type into.
    /// `startsBlank` is false when a session without a selfie begins from a library photo: that
    /// photo becomes the first piece instead of a blank one.
    // MARK: - Editing a post (decision 119)

    /// The post being edited, or nil while posting a new one.
    private(set) var editingSessionId: UUID?
    /// Loading the post to edit, and why it couldn't be.
    var isLoadingPost = false
    var loadError: String?
    /// The post as it was loaded, to tell whether anything changed.
    var savedSnapshot: EditSnapshot?
    /// The erg event the post counted for when it was loaded (it may have closed since).
    var loadedErgEventId: UUID?
    /// The main piece's numbers when it was loaded, so a closed event is kept only while they stand.
    var loadedMainNumbers: [Int]?

    /// Edit post: Review over a posted session, loaded by `loadPostToEdit()`.
    convenience init(editingSessionId: UUID) {
        self.init(selfieJPEG: nil, isLiveCapture: false, startsBlank: false)
        self.editingSessionId = editingSessionId
    }

    init(selfieJPEG: Data?, isLiveCapture: Bool, startsBlank: Bool = true, linkedWorkout: CoachWorkout? = nil) {
        self.selfieJPEG = selfieJPEG
        self.isLiveCapture = isLiveCapture
        self.linkedWorkout = linkedWorkout
        if let zone = linkedWorkout?.zone.flatMap(TrainingZone.init(rawValue:)) {
            self.zone = zone
        }
        if !isLiveCapture && startsBlank {
            segments = [DraftSegment(manualLabel: .main)]
        }
    }

    /// The piece that leads the post on the feed (docs/design/v2-decisions.md
    /// #10): for a test, the Main piece; otherwise the fastest average split
    /// among pieces that aren't warm-up or cool-down, earliest on a tie. Falls
    /// back to Main, then the first piece, when nothing qualifies.
    var leadSegmentID: DraftSegment.ID? {
        Self.leadSegmentID(in: segments, isTest: sessionKind.test != nil)
    }

    static func leadSegmentID(in segments: [DraftSegment], isTest: Bool) -> DraftSegment.ID? {
        let main = segments.first { $0.label == .main }
        if isTest, let main { return main.id }
        let candidates = segments.filter { $0.label != .warmup && $0.label != .cooldown && $0.splitMs > 0 }
        if let fastest = candidates.min(by: { $0.splitMs < $1.splitMs }) {
            return fastest.id
        }
        return main?.id ?? segments.first?.id
    }

    /// The standard tests and the rower's club tests: what a piece or rep can be ranked on.
    var rankingTests: [StandardTest] { StandardTest.all + clubTests.map(\.asTest) }

    /// The results this session would put on the test leaderboards (decision 104): the best piece
    /// or rep for each test it meets. Photographed pieces only.
    var autoRankedResults: [AutoRanking.Result] {
        let pieces = segments.filter { !$0.isManual }.map { segment in
            AutoRanking.Piece(segmentId: segment.id, label: segment.label, distanceM: segment.distanceM,
                              timeMs: segment.timeMs, isInterval: segment.isInterval, reps: segment.postedReps)
        }
        return AutoRanking.results(for: pieces, tests: rankingTests)
    }

    /// Whether a new test result beats the rower's previous best for that
    /// test: faster for a distance test, further for a timed one. With no
    /// earlier result, the first one is the best so far and counts.
    static func isNewBest(
        test: StandardTest, distanceM: Int, timeMs: Int,
        previous: [(distanceM: Int, timeMs: Int)]
    ) -> Bool {
        guard !previous.isEmpty else { return true }
        if test.isDurationBased {
            return distanceM > previous.map(\.distanceM).max() ?? 0
        }
        return timeMs < previous.map(\.timeMs).min() ?? Int.max
    }

    /// Answers the suggestion. Yes picks that test in the Session type
    /// dropdown; No hides the suggestion for that test. Nothing is written
    /// until Post.
    func decideTest(accepted: Bool) {
        decidedTestKey = detectedTest?.key
        if accepted, let test = detectedTest {
            sessionKind = .test(test)
        }
    }

    /// Reads the numbers off a photo. Vision OCR by default; tests replace it.
    @ObservationIgnored
    var fieldReader: (Data) async -> ParsedMonitorFields = { await ReviewSheetViewModel.extractFields(from: $0) }

    /// The photos a session starts with (Log's library button can pass several), each with when it
    /// was taken when the photo says (`takenAt`, in the same order; shorter or empty is fine). The
    /// first becomes a piece even if it doesn't look like a monitor; the rest are read like any
    /// added photo.
    @MainActor
    func addInitialPhotos(_ jpegs: [Data], takenAt: [Date?] = []) async {
        guard let first = jpegs.first else { return }
        func taken(_ index: Int) -> Date? { takenAt.indices.contains(index) ? takenAt[index] : nil }
        await addSegment(from: first, takenAt: taken(0))
        for (index, jpeg) in jpegs.enumerated().dropFirst() { await addPhoto(jpeg, takenAt: taken(index)) }
    }

    /// Runs OCR on a monitor photo (just taken, or picked from the library) and appends it as a new
    /// segment. The first segment defaults to Main (the common case — one
    /// photo, one piece); anything added after defaults to Extra rather than
    /// guessing which of warmup/main/cooldown it is.
    @MainActor
    func addSegment(from jpeg: Data, takenAt: Date? = nil) async {
        isProcessingPhoto = true
        defer { isProcessingPhoto = false }

        let fields = await fieldReader(jpeg)
        if joinNextScreen(fields, photo: jpeg, takenAt: takenAt) { return }
        let label: SegmentLabel = segments.isEmpty ? .main : .extra
        segments.append(DraftSegment(label: label, photoJPEG: jpeg, fields: fields, takenAt: takenAt))
    }

    /// A photo of another screen of a workout already on Review (the same total at the top, for an
    /// interval workout or a continuous piece) joins that piece instead of becoming a new one, so
    /// every rep counts on the leaderboards (decision 104). The piece's screens are then put in
    /// workout order, whatever order they were added in (`ScreenOrder`), and their rows joined
    /// again, each kept once (`NotepadRules.join`). The photo is kept on the piece, in that order.
    ///
    /// The same total joins whether or not each screen read as intervals: one screen's title or
    /// rest row may not show. Any screen of the workout read as intervals makes the piece intervals
    /// (user, 2026-12-13: added the other way round, a 10 × 500m became one 5k piece).
    @discardableResult
    func joinNextScreen(_ fields: ParsedMonitorFields, photo: Data, takenAt: Date? = nil) -> Bool {
        guard let time = fields.elapsedTimeMs.value, let distance = fields.distanceM.value else { return false }
        let rows = (fields.isInterval ? fields.repRows : fields.splitRows) ?? []
        guard !rows.isEmpty,
              let index = segments.firstIndex(where: {
                  !$0.isManual && $0.readTimeMs == time && $0.readDistanceM == distance
              })
        else { return false }
        segments[index].addScreens([DraftScreen(photos: [DraftPhoto(jpeg: photo)], rows: rows, takenAt: takenAt)],
                                   interval: fields.isInterval, repDistanceM: fields.repDistanceM)
        return true
    }

    /// Joins a piece onto the one above it by hand, for screens the reader didn't match: this
    /// piece's screens join the earlier piece's, all put in workout order with their rows joined
    /// (`DraftSegment.addScreens`), then this piece is removed. A no-op for the first piece or a
    /// manual one. If either was read as intervals the joined piece is intervals, every screen's
    /// rows kept as reps (user, 2026-12-13): one screen of a workout read as a continuous piece
    /// only because its title or rest row didn't show.
    func joinWithPrevious(_ id: DraftSegment.ID) {
        guard let index = segments.firstIndex(where: { $0.id == id }), !segments[index].isManual,
              let previous = segments[..<index].lastIndex(where: { !$0.isManual })
        else { return }
        let removed = segments.remove(at: index)
        var screens = removed.screens
        if screens.allSatisfy({ $0.rows.isEmpty }), !screens.isEmpty {
            screens[0].rows = removed.isInterval ? removed.repRows : removed.splitRows
        }
        segments[previous].addScreens(screens, interval: removed.isInterval, repDistanceM: removed.repDistanceM)
    }

    /// Adds a blank piece to a manual entry, e.g. a warm-up before the main
    /// piece.
    func addManualSegment() {
        segments.append(DraftSegment(manualLabel: segments.isEmpty ? .main : .extra))
    }

    func removeSegment(_ id: DraftSegment.ID) {
        segments.removeAll { $0.id == id }
    }

    /// Adds a photo from the camera or the library and decides, without
    /// asking, what it is: a monitor photo becomes a piece (its numbers read,
    /// editable, added to the total); anything else is an environment photo
    /// (docs/design/v2-decisions.md #8–9).
    @MainActor
    func addPhoto(_ jpeg: Data, takenAt: Date? = nil) async {
        isProcessingPhoto = true
        defer { isProcessingPhoto = false }

        let fields = await fieldReader(jpeg)
        if fields.looksLikeMonitor {
            if joinNextScreen(fields, photo: jpeg, takenAt: takenAt) { return }
            let label: SegmentLabel = segments.isEmpty ? .main : .extra
            segments.append(DraftSegment(label: label, photoJPEG: jpeg, fields: fields, takenAt: takenAt))
        } else if galleryPhotos.count < Self.maxGalleryPhotos {
            galleryPhotos.append(GalleryPhoto(jpeg: jpeg, fields: fields))
        }
    }

    /// Whether "Not a monitor photo" is offered: more than one piece, and every photo of this one
    /// fits in the gallery, so the action never silently does nothing.
    func canMoveToGallery(_ segment: DraftSegment) -> Bool {
        !segment.isManual && segments.count > 1
            && galleryPhotos.count + segment.photos.count <= Self.maxGalleryPhotos
    }

    /// Whether "Same workout as the piece above" is offered: this piece has a photo and an
    /// earlier photographed piece sits above it.
    func canJoinWithPrevious(_ segment: DraftSegment) -> Bool {
        guard !segment.isManual, let index = segments.firstIndex(where: { $0.id == segment.id }) else { return false }
        return segments[..<index].contains { !$0.isManual }
    }

    /// Correction when a piece's photo isn't really a monitor: it moves to
    /// the environment photos and its numbers leave the total.
    func moveSegmentToGallery(_ id: DraftSegment.ID) {
        guard let index = segments.firstIndex(where: { $0.id == id }),
              let first = segments[index].photos.first,
              galleryPhotos.count + segments[index].photos.count <= Self.maxGalleryPhotos
        else { return }
        let segment = segments.remove(at: index)
        // Keep the piece's numbers on its first photo so moving it back is lossless; the next
        // screens' photos go too, so none is dropped.
        let kept = ParsedMonitorFields(
            elapsedTimeMs: MonitorField(value: segment.timeMs > 0 ? segment.timeMs : nil, confidence: 1),
            distanceM: MonitorField(value: segment.distanceM > 0 ? segment.distanceM : nil, confidence: 1),
            splitMs: MonitorField(value: segment.splitMs > 0 ? segment.splitMs : nil, confidence: 1),
            rate: MonitorField(value: segment.rate > 0 ? segment.rate : nil, confidence: 1)
        )
        galleryPhotos.append(GalleryPhoto(jpeg: first, fields: kept))
        for jpeg in segment.photos.dropFirst() { galleryPhotos.append(GalleryPhoto(jpeg: jpeg, fields: nil)) }
    }

    /// Correction the other way: an environment photo that is a monitor
    /// becomes a piece, pre-filled with whatever the reader managed (often
    /// nothing, so the rower types the numbers).
    func readGalleryPhotoAsMonitor(_ id: GalleryPhoto.ID) {
        guard let index = galleryPhotos.firstIndex(where: { $0.id == id }) else { return }
        let photo = galleryPhotos.remove(at: index)
        let empty = ParsedMonitorFields(elapsedTimeMs: .empty, distanceM: .empty, splitMs: .empty, rate: .empty)
        let label: SegmentLabel = segments.isEmpty ? .main : .extra
        segments.append(DraftSegment(label: label, photoJPEG: photo.jpeg, fields: photo.fields ?? empty))
    }

    func addGalleryPhoto(_ jpeg: Data) {
        galleryPhotos.append(GalleryPhoto(jpeg: jpeg, fields: nil))
    }

    func removeGalleryPhoto(_ id: GalleryPhoto.ID) {
        galleryPhotos.removeAll { $0.id == id }
    }

    /// Off the main actor: decoding the photo, Vision and the parser together take most of a second.
    @concurrent
    nonisolated private static func extractFields(from jpeg: Data) async -> ParsedMonitorFields {
        let empty = ParsedMonitorFields(elapsedTimeMs: .empty, distanceM: .empty, splitMs: .empty, rate: .empty)
        guard let image = UIImage(data: jpeg) else { return empty }
        do {
            let observations = try await OCRService.recognizeText(in: image)
            let table = MonitorParser.intervalRows(observations)
            // Reps on the screen make it an interval workout even when the title didn't read.
            var fields = MonitorParser.withRepsFromRows(MonitorParser.parse(observations), rows: table)
            if fields.isInterval {
                // An interval workout's reps, each ranked on its own (decision 104).
                fields.repRows = table.filter { !$0.isSummary }
            } else {
                // A continuous piece's 500m rows, for the coach's test notepad (NP3).
                fields.splitRowsMs = MonitorParser.splitRows(table)
                if fields.splitRowsMs != nil { fields.splitRows = table.filter { !$0.isSummary } }
            }
            return fields
        } catch {
            return empty
        }
    }

    // MARK: - Post

    /// Not the full `Session` model — the DB fills in `posted_at`/`created_at`
    /// itself. `id` is supplied so the photo uploads that precede this insert
    /// can be named after it.
    private struct NewSession: Encodable {
        let id: UUID
        let userId: UUID
        let type: SessionType
        let caption: String?
        let visibility: PostVisibility
        let workoutLabel: String
        let zone: String
        let rpe: Int?
        let totalDistanceM: Int
        let totalTimeMs: Int
        let avgSplitMs: Int?
        let avgRate: Double?
        let photoVerified: Bool
        let loggedLate: Bool
        let capturedAt: Date
        let sessionDate: String
        let isNewPB: Bool
        let workoutId: UUID?
        /// Counted on the leaderboards, so deleting it takes the right metres off (decision 63).
        let isRanked: Bool
        /// The erg event it counts for (decision 91); left out of the row when none.
        let ergEventId: UUID?

        enum CodingKeys: String, CodingKey {
            case id
            case userId = "user_id"
            case type, caption, visibility
            case isNewPB = "is_new_pb"
            case workoutLabel = "workout_label"
            case zone, rpe
            case totalDistanceM = "total_distance_m"
            case totalTimeMs = "total_time_ms"
            case avgSplitMs = "avg_split_ms"
            case avgRate = "avg_rate"
            case photoVerified = "photo_verified"
            case loggedLate = "logged_late"
            case capturedAt = "captured_at"
            case sessionDate = "session_date"
            case workoutId = "workout_id"
            case isRanked = "is_ranked"
            case ergEventId = "erg_event_id"
        }
    }

    private struct NewSegment: Encodable {
        /// `DraftSegment.id`, reused as the posted row's own id — so the
        /// Main segment's id is already known for `test_results.segment_id`
        /// without a round trip to read back what the insert generated.
        let id: UUID
        let sessionId: UUID
        let label: SegmentLabel
        let position: Int
        let distanceM: Int
        let timeMs: Int
        let splitMs: Int
        let rate: Double
        /// Nil for a manual piece — there is no monitor photo.
        let monitorPhotoPath: String?
        /// Nil for a manual piece — nothing was read, so there is no
        /// confidence to record (`segments.ocr_confidence` is nullable).
        let ocrConfidence: Double?
        let wasEdited: Bool
        let isLead: Bool
        /// Interval rep distance read off the monitor (decision 31); omitted when nil.
        let repDistanceM: Int?
        /// A continuous piece's 500m split rows, for the coach's test notepad (NP3); omitted when
        /// nil, so posting works on a project the NP3 migration hasn't reached for every other piece.
        let splits500Ms: [Int]?
        /// An interval workout, and its reps' times and metres in order (decision 104). Omitted on
        /// a continuous piece, so posting one works before the migration has run.
        let isInterval: Bool?
        let repTimesMs: [Int]?
        let repDistancesM: [Int]?
        /// The photos of the next screens joined onto this piece (screen 2 onwards); omitted when
        /// there are none, so posting works before the erg-photos migration has run.
        let screenPhotoPaths: [String]?
        /// Each posted rep's rate, `0` where unread, in the order of `repTimesMs`; omitted like it.
        let repRates: [Int]?

        enum CodingKeys: String, CodingKey {
            case id
            case screenPhotoPaths = "screen_photo_paths"
            case repRates = "rep_rates"
            case isLead = "is_lead"
            case repDistanceM = "rep_distance_m"
            case splits500Ms = "splits_500_ms"
            case isInterval = "is_interval"
            case repTimesMs = "rep_times_ms"
            case repDistancesM = "rep_distances_m"
            case sessionId = "session_id"
            case label, position
            case distanceM = "distance_m"
            case timeMs = "time_ms"
            case splitMs = "split_ms"
            case rate
            case monitorPhotoPath = "monitor_photo_path"
            case ocrConfidence = "ocr_confidence"
            case wasEdited = "was_edited"
        }
    }

    private struct NewSessionPhoto: Encodable {
        let sessionId: UUID
        let position: Int
        let path: String

        enum CodingKeys: String, CodingKey {
            case sessionId = "session_id"
            case position, path
        }
    }

    /// One per test the session's pieces or reps meet (decision 104), whatever the Session type
    /// says. `genderAtTime`/`categoryAtTime` are snapshots of the
    /// profile *at post time*, not a join — docs/schema.sql: reading them
    /// live would let a later profile edit silently rewrite history and the
    /// rankings.
    private struct NewTestResult: Encodable {
        let userId: UUID
        let sessionId: UUID
        let segmentId: UUID
        let distanceKey: String
        let distanceM: Int
        let timeMs: Int
        let splitMs: Int
        let genderAtTime: RowerGender
        let categoryAtTime: RowerCategory

        enum CodingKeys: String, CodingKey {
            case userId = "user_id"
            case sessionId = "session_id"
            case segmentId = "segment_id"
            case distanceKey = "distance_key"
            case distanceM = "distance_m"
            case timeMs = "time_ms"
            case splitMs = "split_ms"
            case genderAtTime = "gender_at_time"
            case categoryAtTime = "category_at_time"
        }
    }

    /// Uploads the selfie, every segment's monitor photo and the gallery
    /// photos, then inserts the `sessions` row, its `segments` and
    /// `session_photos` rows — in that order, so a failed insert never
    /// leaves orphaned storage objects with no row pointing at them, and a
    /// failed upload never leaves a DB row with a dangling photo path.
    @MainActor
    func post() async -> Bool {
        guard canPost else { return false }
        // Rowed in turns: one upload posts for every rower (decision 112).
        if rowsInTurns && showsTurns { return await postInTurns() }
        isPosting = true
        postError = nil
        defer { isPosting = false }

        if let problem = await moderationProblem() {
            postError = problem
            return false
        }

        do {
            let userId = try await SupabaseService.shared.auth.session.user.id
            let sessionId = UUID()

            if let selfieJPEG {
                try await StorageService.uploadSessionPhoto(selfieJPEG, bucket: "selfies", userId: userId, sessionId: sessionId)
            }

            var monitorPaths: [String?] = []
            var screenPaths: [[String]] = []
            for (index, segment) in segments.enumerated() {
                if let jpeg = segment.photos.first {
                    monitorPaths.append(try await StorageService.uploadSegmentPhoto(
                        jpeg, userId: userId, sessionId: sessionId, position: index
                    ))
                } else {
                    monitorPaths.append(nil)
                }
                // The next screens joined onto this piece, kept as screen 1, 2, ….
                var extraPaths: [String] = []
                for (offset, jpeg) in segment.photos.dropFirst().enumerated() {
                    extraPaths.append(try await StorageService.uploadSegmentScreen(
                        jpeg, userId: userId, sessionId: sessionId, position: index, screen: offset + 1
                    ))
                }
                screenPaths.append(extraPaths)
            }

            var galleryPaths: [String] = []
            for (index, photo) in galleryPhotos.enumerated() {
                galleryPaths.append(try await StorageService.uploadGalleryPhoto(
                    photo.jpeg, userId: userId, sessionId: sessionId, index: index
                ))
            }

            let sessionDate = Self.localDay(Date())

            // Every photographed Main or Extra piece, and every rep, at a test's distance or time
            // goes on that test's leaderboard, whatever the Session type says (decision 104). A
            // new PB is any of them beating the rower's earlier results for its test, judged
            // before this session's results are recorded (decision 12). Off the leaderboards, or
            // typed in, nothing is ranked.
            let rankedResults = isManual || !includeOnLeaderboards ? [] : autoRankedResults
            var isNewPB = false
            if !rankedResults.isEmpty {
                struct PreviousResult: Decodable {
                    let distanceKey: String
                    let distanceM: Int
                    let timeMs: Int
                    enum CodingKeys: String, CodingKey {
                        case distanceKey = "distance_key"
                        case distanceM = "distance_m"
                        case timeMs = "time_ms"
                    }
                }
                let previous: [PreviousResult] = try await SupabaseService.shared
                    .from("test_results")
                    .select("distance_key, distance_m, time_ms")
                    .eq("user_id", value: userId)
                    .in("distance_key", values: rankedResults.map(\.key))
                    .execute()
                    .value
                isNewPB = rankedResults.contains { result in
                    guard let test = rankingTests.first(where: { $0.key == result.key }) else { return false }
                    let earlier = previous.filter { $0.distanceKey == result.key }.map { ($0.distanceM, $0.timeMs) }
                    return AutoRanking.isNewBest(result, test: test, previous: earlier)
                }
            }

            let newSession = NewSession(
                id: sessionId,
                userId: userId,
                type: .erg,
                caption: caption.isEmpty ? nil : caption,
                visibility: visibility,
                workoutLabel: sessionKind.testLabel ?? zone.rawValue,
                zone: zone.rawValue,
                rpe: rpe,
                totalDistanceM: totalDistanceM,
                totalTimeMs: totalTimeMs,
                avgSplitMs: avgSplitMs,
                avgRate: avgRate,
                photoVerified: !isManual,
                loggedLate: false,
                capturedAt: Date(),
                sessionDate: sessionDate,
                isNewPB: isNewPB,
                workoutId: linkedWorkout?.id,
                isRanked: !isManual && includeOnLeaderboards,
                ergEventId: countsForEvent ? matchingEvent?.id : nil
            )
            try await SupabaseService.shared.from("sessions").insert(newSession).execute()

            let leadID = leadSegmentID
            let newSegments = segments.enumerated().map { index, segment in
                NewSegment(
                    id: segment.id,
                    sessionId: sessionId,
                    label: segment.label,
                    position: index,
                    distanceM: segment.distanceM,
                    timeMs: segment.timeMs,
                    splitMs: segment.splitMs,
                    rate: segment.rate,
                    monitorPhotoPath: monitorPaths[index],
                    ocrConfidence: segment.isManual ? nil : segment.ocrConfidence,
                    wasEdited: segment.numbersEdited,
                    isLead: segment.id == leadID,
                    repDistanceM: segment.repDistanceM,
                    splits500Ms: segment.postedSplitRowsMs,
                    isInterval: segment.isInterval ? true : nil,
                    repTimesMs: segment.isInterval && !segment.postedReps.isEmpty ? segment.postedReps.map(\.timeMs) : nil,
                    repDistancesM: segment.isInterval && !segment.postedReps.isEmpty ? segment.postedReps.map(\.distanceM) : nil,
                    screenPhotoPaths: screenPaths[index].isEmpty ? nil : screenPaths[index],
                    repRates: segment.isInterval && !segment.postedReps.isEmpty ? segment.postedRepRates : nil
                )
            }
            try await SupabaseService.shared.from("segments").insert(newSegments).execute()

            if !galleryPaths.isEmpty {
                let rows = galleryPaths.enumerated().map { index, path in
                    NewSessionPhoto(sessionId: sessionId, position: index, path: path)
                }
                try await SupabaseService.shared.from("session_photos").insert(rows).execute()
            }

            // A manual entry never ranks; a photographed one ranks unless
            // the rower switched "Include on leaderboards" off.
            let isRanked = !isManual && includeOnLeaderboards
            try await Self.addToDailyTotal(
                userId: userId, day: sessionDate, distanceM: totalDistanceM, isRanked: isRanked
            )

            if !rankedResults.isEmpty {
                let profile: Profile = try await SupabaseService.shared
                    .from("profiles")
                    .select()
                    .eq("id", value: userId)
                    .single()
                    .execute()
                    .value
                if let gender = profile.gender {
                    let rows = rankedResults.map { result in
                        NewTestResult(
                            userId: userId,
                            sessionId: sessionId,
                            segmentId: result.segmentId,
                            distanceKey: result.key,
                            distanceM: result.distanceM,
                            timeMs: result.timeMs,
                            splitMs: result.splitMs,
                            genderAtTime: gender,
                            categoryAtTime: profile.category
                        )
                    }
                    try await SupabaseService.shared.from("test_results").insert(rows).execute()
                }
            }

            // Who they trained with. The post is already saved, so a failure here only leaves it
            // untagged: the tags can be added from the post afterwards.
            if !taggedIds.isEmpty {
                do {
                    try await TagService.set(taggedIds, on: sessionId)
                } catch {
                    print("Tagging the new post failed (\(sessionId)): \(error)")
                }
            }

            return true
        } catch {
            postError = error.localizedDescription
            return false
        }
    }

    /// Filtering, task 17: every caption and photo is checked *before* anything is uploaded or
    /// written, so a rejected post never reaches Storage or the database at all. The reason it
    /// can't be posted, or nil.
    @MainActor
    func moderationProblem() async -> String? {
        if TextFilterService.isBlocked(caption) {
            return "That caption isn't allowed. Please rephrase it."
        }
        let allPhotos = [selfieJPEG].compactMap { $0 }
            + segments.flatMap(\.photos)
            + galleryPhotos.map(\.jpeg)
        for jpeg in allPhotos {
            guard let image = UIImage(data: jpeg) else { continue }
            if await ImageModerationService.check(image) == .blocked {
                return "One of your photos couldn't be posted."
            }
        }
        return nil
    }

    /// The rower's local calendar day, `yyyy-MM-dd` — what streaks and charts key off.
    static func localDay(_ date: Date) -> String {
        let formatter = DateFormatter()
        formatter.calendar = Calendar.current
        formatter.timeZone = .current
        formatter.dateFormat = "yyyy-MM-dd"
        return formatter.string(from: date)
    }

    // MARK: - Rowed in turns

    /// The signed-in rower, who is "You" in the turns list. Set from `ViewerContext` by
    /// `loadPoster()`; tests set it directly.
    var posterId: UUID? { didSet { if rowsInTurns { seedTurnRowers() } } }
    /// Several rowers took turns on this one erg.
    var rowsInTurns = false {
        didSet {
            if rowsInTurns { seedTurnRowers() }
            refreshTurns()
        }
    }
    /// Who rowed, in turn order. Always holds the poster once switched on.
    var turnRowers: [UUID] = [] { didSet { refreshTurns() } }
    /// Pieces moved to someone other than the rotation's pick, by `TurnPiece.key`, so a move stays
    /// with its piece when a segment before it is joined or removed.
    private(set) var turnOverrides: [TurnPieceKey: UUID] = [:]
    /// The tagged people from before turns took over the list, given back when turns go off.
    private var taggedIdsBeforeTurns: [UUID]?
    /// The owner of every piece, in workout order.
    private(set) var turnOwners: [UUID] = []
    /// People who can be added to the turns, loaded when the section appears.
    var turnPartners: [TurnPartner] = []
    /// Set once a load succeeded, whether it found anyone or not.
    private(set) var hasLoadedTurnPartners = false
    private var isLoadingTurnPartners = false

    /// The pieces of the workout, as handed out in turns.
    var turnPieces: [TurnPiece] { TurnRules.pieces(in: segments) }

    /// The section shows when two or more pieces were read off photos, live or from the library
    /// (decision 112: a library upload posts in turns too, unranked).
    var showsTurns: Bool {
        // Editing a post changes that post alone: rowing in turns is for posting.
        guard editingSessionId == nil else { return false }
        let photographed = Set(segments.filter { !$0.isManual }.map(\.id))
        return turnPieces.filter { photographed.contains($0.segmentId) }.count >= 2
    }

    /// The segments whose photos a turns post uploads: those that gave at least one piece.
    var turnsPhotoSegmentIds: Set<DraftSegment.ID> { Set(turnPieces.map(\.segmentId)) }

    /// Why the turns can't be posted yet, if they can't.
    /// Every post needs its rower to have rowed something, and the poster's own post goes up too:
    /// so the poster and at least one other rower must each own a piece.
    var turnsProblem: String? {
        guard rowsInTurns, showsTurns else { return nil }
        if segments.contains(where: TurnRules.isWarmupOrCooldown) {
            return "Rowed in turns can't include a warm-up or cool-down. Remove it, or label it Main or Extra."
        }
        if turnRowers.count < 2 { return "Pick at least one person you rowed with." }
        if let posterId, !turnOwners.contains(posterId) { return "Give yourself at least one piece." }
        if !turnOwners.contains(where: { $0 != posterId }) { return "Give a piece to someone you rowed with." }
        return nil
    }

    /// Sets who rowed and in what order. The poster is always kept in.
    func setTurnRowers(_ ids: [UUID]) {
        var rowers: [UUID] = []
        for id in ids where !rowers.contains(id) { rowers.append(id) }
        if let posterId, !rowers.contains(posterId) { rowers.insert(posterId, at: 0) }
        turnRowers = rowers
    }

    /// Hands one piece to a rower other than the rotation's pick; handing it back to that pick
    /// returns it to the rotation.
    func moveTurnPiece(_ pieceId: Int, to rower: UUID) {
        let pieces = turnPieces
        guard turnRowers.contains(rower), pieces.indices.contains(pieceId) else { return }
        let base = TurnRules.rotation(pieceCount: pieces.count, rowers: turnRowers)
        let key = pieces[pieceId].key
        if base[pieceId] == rower {
            turnOverrides[key] = nil
        } else {
            turnOverrides[key] = rower
        }
        refreshTurns()
    }

    /// What to call a rower in the turns list.
    func turnName(for id: UUID) -> String {
        if id == posterId { return "You" }
        return turnPartners.first { $0.id == id }?.displayName ?? "Rower"
    }

    /// Where the turns list gets its people and the poster's id; tests swap them.
    @ObservationIgnored var partnerLoader: () async throws -> [TurnPartner] = { try await TagService.turnPartners() }
    @ObservationIgnored var posterLoader: () async throws -> UUID = { try await ViewerContext.shared.current().userId }

    /// Loads who can share the erg, and the poster's id. A failed load is retried on the next
    /// call; only a successful one (even with nobody in it) is remembered.
    @MainActor
    func loadTurnPartners() async {
        if posterId == nil, let id = try? await posterLoader() { posterId = id }
        guard !hasLoadedTurnPartners, !isLoadingTurnPartners else { return }
        isLoadingTurnPartners = true
        defer { isLoadingTurnPartners = false }
        do {
            turnPartners = try await partnerLoader()
            hasLoadedTurnPartners = true
        } catch {
            // Leave the flag false: the next appearance or sheet open tries again.
        }
    }

    private func seedTurnRowers() {
        guard turnRowers.isEmpty, let posterId else { return }
        turnRowers = [posterId]
    }

    /// Recomputes who owns each piece after the rowers or the pieces change, dropping moves whose
    /// piece or rower is gone, and keeps the tagged list to the other rowers while turns are on.
    /// When turns go off (or the section hides) the tagged list goes back to what it was.
    private func refreshTurns() {
        let pieces = turnPieces
        let keys = Set(pieces.map(\.key))
        let valid = turnOverrides.filter { keys.contains($0.key) && turnRowers.contains($0.value) }
        if valid != turnOverrides { turnOverrides = valid }
        var owners = TurnRules.rotation(pieceCount: pieces.count, rowers: turnRowers)
        for (index, piece) in pieces.enumerated() where index < owners.count {
            if let rower = turnOverrides[piece.key] { owners[index] = rower }
        }
        if owners != turnOwners { turnOwners = owners }
        if rowsInTurns && showsTurns {
            if taggedIdsBeforeTurns == nil { taggedIdsBeforeTurns = taggedIds }
            let others = turnRowers.filter { $0 != posterId }
            if others != taggedIds { taggedIds = others }
        } else if let before = taggedIdsBeforeTurns {
            taggedIdsBeforeTurns = nil
            if before != taggedIds { taggedIds = before }
        }
    }

    /// Everyone tagged, by name, as the post page will name them: clubmates, and the friends who
    /// rowed in turns (they're tagged automatically). Names come from whichever list has them, so
    /// someone tagged shows before the tag picker has ever been opened (user, 2026-12-11: "I can't
    /// see who I tagged").
    var taggedNames: [String] {
        taggedIds.compactMap { id in
            clubmates.first { $0.id == id }?.displayName ?? turnPartners.first { $0.id == id }?.displayName
        }
    }

    /// Loads who can be tagged, once.
    @MainActor
    func loadClubmates() async {
        guard clubmates.isEmpty, !isLoadingClubmates else { return }
        isLoadingClubmates = true
        defer { isLoadingClubmates = false }
        clubmates = (try? await TagService.clubmates()) ?? []
    }

    /// The picker's choice, keeping the order people were first ticked in.
    func setTagged(_ ids: Set<UUID>) {
        // Rowing in turns, everyone who rowed stays tagged: they each get the post.
        let ids = rowsInTurns && showsTurns ? ids.union(turnRowers.filter { $0 != posterId }) : ids
        taggedIds = taggedIds.filter { ids.contains($0) } + clubmates.map(\.id).filter { ids.contains($0) && !taggedIds.contains($0) }
    }

    /// Increments (never overwrites) the user's `daily_totals` row for this
    /// session's day. No task builds a trigger or Edge Function for this, so
    /// it happens here, client-side, right after the row it's summarizing
    /// exists — every leaderboard and profile chart reads only from this
    /// table, so a session that doesn't reach it is invisible everywhere.
    ///
    /// The personal columns always grow; the `ranked_*` columns the
    /// leaderboards read grow only for a ranked session.
    private struct DailyTotalUpsert: Encodable {
        let userId: UUID
        let day: String
        let distanceM: Int
        let ergDistanceM: Int
        let sessionCount: Int
        let rankedDistanceM: Int
        let rankedErgDistanceM: Int

        enum CodingKeys: String, CodingKey {
            case userId = "user_id"
            case day
            case distanceM = "distance_m"
            case ergDistanceM = "erg_distance_m"
            case sessionCount = "session_count"
            case rankedDistanceM = "ranked_distance_m"
            case rankedErgDistanceM = "ranked_erg_distance_m"
        }
    }

    private static func addToDailyTotal(
        userId: UUID, day: String, distanceM: Int, isRanked: Bool
    ) async throws {
        let existing: [DailyTotal] = try await SupabaseService.shared
            .from("daily_totals")
            .select()
            .eq("user_id", value: userId)
            .eq("day", value: day)
            .execute()
            .value
        let current = existing.first

        // Every session is an erg session (decision 54).
        let upsert = DailyTotalUpsert(
            userId: userId,
            day: day,
            distanceM: (current?.distanceM ?? 0) + distanceM,
            ergDistanceM: (current?.ergDistanceM ?? 0) + distanceM,
            sessionCount: (current?.sessionCount ?? 0) + 1,
            rankedDistanceM: (current?.rankedDistanceM ?? 0) + (isRanked ? distanceM : 0),
            rankedErgDistanceM: (current?.rankedErgDistanceM ?? 0) + (isRanked ? distanceM : 0)
        )
        try await SupabaseService.shared
            .from("daily_totals")
            .upsert(upsert, onConflict: "user_id,day")
            .execute()
    }
}
