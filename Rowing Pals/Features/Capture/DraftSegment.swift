//
//  DraftSegment.swift
//  Rowing Pals
//

import Foundation

/// A segment as it exists in the review sheet, before posting — its monitor photos plus their
/// OCR-extracted (or hand-corrected) fields, not yet written to Supabase. `Segment` (Core/Models)
/// is the posted row; this is its draft. When a post is edited its pieces load back as drafts.
struct DraftSegment: Identifiable {
    enum Field: Hashable {
        case distance, time, split, rate
    }

    let id: UUID
    var label: SegmentLabel
    /// The piece's screens in workout order (`ScreenOrder`): its first screen, then the next screens
    /// joined onto it. Empty for a manually entered segment — there is no monitor photo.
    var screens: [DraftScreen]
    /// Every monitor photo of this piece, in workout order. Setting it keeps the rows already read,
    /// on the first screen.
    var photos: [Data] {
        get { screens.flatMap { $0.photos.map(\.jpeg) } }
        set {
            let rows = isInterval ? repRows : splitRows
            screens = newValue.enumerated().map { index, jpeg in
                DraftScreen(photos: [DraftPhoto(jpeg: jpeg)], rows: index == 0 ? rows : [], takenAt: nil)
            }
        }
    }
    /// Every photo with where it's stored, for saving an edited post.
    var draftPhotos: [DraftPhoto] { screens.flatMap(\.photos) }
    /// The first photo, for the places that show one.
    var photoJPEG: Data? { photos.first }
    var distanceM: Int
    var timeMs: Int
    var splitMs: Int
    var rate: Double
    /// The mean of the four raw OCR confidences at the moment this segment
    /// was created — stored on the posted row's `ocr_confidence` regardless
    /// of any hand edits since, as a record of how much to trust the photo.
    let ocrConfidence: Double
    /// Fields the OCR pass returned with no reading, or read with low
    /// confidence — these get the cyan underline and initial focus in the
    /// review sheet, never red (CLAUDE.md: this is expected, not an error).
    var lowConfidenceFields: Set<Field>
    /// Set whenever a field is typed in; what's posted as `was_edited` is `numbersEdited`.
    var wasEdited = false
    /// Interval rep distance, read off the monitor's workout title
    /// ("8x500m/1:00r" → 500). Nil for a continuous piece, a timed-rep workout or a manual entry.
    var repDistanceM: Int?
    /// The rows the monitor showed under a continuous piece (a 2k's four 500m rows), joined across
    /// its screens in order (NP3). Empty for a manual entry or an interval workout.
    var splitRows: [MonitorRow] = []
    /// The split of each of those rows (NP3). Nil when there are none.
    var splitRowsMs: [Int]? {
        let splits = splitRows.compactMap(\.splitMs)
        return splits.isEmpty ? nil : splits
    }
    /// The metres read off the photo (or as posted, for a post being edited): with `readTimeMs` it
    /// tells a photo of the next screen of the same workout from a new piece (decision 104).
    private(set) var readDistanceM: Int?
    private(set) var readTimeMs: Int?
    /// The total row read off the photo doesn't add up; Review says so while it's as read
    /// (`totalDoesntAddUp`).
    private(set) var totalReadDoesntAddUp = false
    /// The rate read off the photo (or as posted), to tell whether the rower changed it.
    private(set) var readRate: Double
    /// A post being edited whose numbers were already changed from the photo's.
    private(set) var wasAlreadyEdited = false
    /// An interval workout: its total never counts for a test, only its reps (decision 104).
    /// Read off the photos; the rower confirms or changes it on Review (`setInterval`).
    var isInterval = false
    /// The rower has answered "intervals or one piece?" on Review (user, 2026-12-13), so the
    /// question gives way to a switch.
    private(set) var intervalAnswered = false
    /// The reps read so far, joined across the piece's screens in order.
    var repRows: [MonitorRow] = []
    /// The reps as the rower corrected them on Review; nil until one is changed. Re-reading the
    /// screens (a photo added) starts again from what was read.
    private(set) var editedReps: [DraftRep]?
    /// A post being edited: its 500m splits as posted (only the splits are stored, not the rows they
    /// were read from), kept until another screen is added.
    private(set) var keptSplits500Ms: [Int]?

    // MARK: - Reps

    /// The reps read off the photos that have both their metres and their time, in order, each with
    /// its rate (`0` where the monitor's rate didn't read).
    ///
    /// When the title gives the rep distance, only reps of that distance count, and never more than
    /// the total allows (user, 2026-12-11: a 10 × 500m of 5000m has 10 reps, however many rows the
    /// photos seemed to show — a 10 × 500m once posted with 15).
    var readReps: [DraftRep] {
        readRepRows.map { DraftRep(distanceM: $0.distanceM ?? 0, timeMs: $0.timeMs ?? 0, rate: $0.rate ?? 0) }
    }

    /// The monitor rows `readReps` come from, one for one.
    var readRepRows: [MonitorRow] {
        let read = repRows.filter { row in
            guard let distance = row.distanceM, distance > 0, let time = row.timeMs, time > 0 else { return false }
            if let repDistanceM, repDistanceM > 0, distance != repDistanceM { return false }
            return true
        }
        guard let expectedRepCount else { return read }
        // More rows than reps: a screen read twice. Drop the repeats before cutting to the count.
        var seen = Set<[Int]>()
        let kept = read.count > expectedRepCount ? read.filter { seen.insert([$0.distanceM ?? 0, $0.timeMs ?? 0]).inserted } : read
        return Array(kept.prefix(expectedRepCount))
    }

    /// The reps as they stand: corrected, or as read.
    var reps: [DraftRep] { editedReps ?? readReps }

    /// Whether every rep of the workout is here: their metres add up to the piece's, or their times
    /// to its time (within the monitor's 0.1 s a rep), and there are as many as the title says. Only
    /// then is there a rep table (user, 2026-12-11: "the app should not attempt to fill in splits
    /// that are not there").
    var repsAreComplete: Bool {
        Self.repsAreComplete(reps, distanceM: distanceM, timeMs: timeMs, expectedCount: expectedRepCount)
    }

    static func repsAreComplete(_ reps: [DraftRep], distanceM: Int, timeMs: Int, expectedCount: Int?) -> Bool {
        guard !reps.isEmpty else { return false }
        if let expectedCount, reps.count != expectedCount { return false }
        let metres = reps.reduce(0) { $0 + $1.distanceM }
        let time = reps.reduce(0) { $0 + $1.timeMs }
        return (distanceM > 0 && metres == distanceM) || (timeMs > 0 && abs(time - timeMs) <= 100 * reps.count)
    }

    /// An interval piece whose photos don't show every rep: Review asks for another photo, and the
    /// post shows the summary only.
    var isMissingReps: Bool { isInterval && !isManual && !repsAreComplete }

    /// The reps as posted: only when every rep is there, each with its metres and time, in order.
    var postedReps: [(distanceM: Int, timeMs: Int)] {
        repsAreComplete ? reps.map { ($0.distanceM, $0.timeMs) } : []
    }

    /// Each posted rep's rate, `0` where the monitor's rate didn't read, in the order of `postedReps`.
    var postedRepRates: [Int] { repsAreComplete ? reps.map(\.rate) : [] }

    /// How many reps the workout has, when its title gives a rep distance that divides the total:
    /// 10 for 10 × 500m. Nil for timed reps or an unread title.
    var expectedRepCount: Int? {
        guard let repDistanceM, repDistanceM > 0, let readDistanceM, readDistanceM % repDistanceM == 0 else { return nil }
        let count = readDistanceM / repDistanceM
        return count > 1 ? count : nil
    }

    /// Corrects one rep. The piece's totals follow its reps (an interval's total is its reps added
    /// up, as the monitor shows it), its split is worked out again and its rate is the reps' mean.
    mutating func setRep(_ index: Int, to rep: DraftRep) {
        var corrected = reps
        guard corrected.indices.contains(index) else { return }
        corrected[index] = rep
        editedReps = corrected
        wasEdited = true
        distanceM = corrected.reduce(0) { $0 + $1.distanceM }
        timeMs = corrected.reduce(0) { $0 + $1.timeMs }
        let rates = corrected.map(\.rate).filter { $0 > 0 }
        if !rates.isEmpty {
            rate = (Double(rates.reduce(0, +)) / Double(rates.count) * 10).rounded() / 10
        }
        recomputeSplit()
    }

    // MARK: - Screens

    /// Adds every screen of another piece found to be the same workout. When those screens read as
    /// intervals the piece becomes intervals (unless the rower already said it's one piece): one of
    /// its screens can read as a continuous piece only because its title or rest row didn't show.
    mutating func addScreens(_ others: [DraftScreen], interval: Bool = false, repDistanceM: Int? = nil) {
        // Rows set on the piece itself (not read screen by screen) belong to its first screen.
        let current = isInterval ? repRows : splitRows
        if !current.isEmpty, screens.allSatisfy({ $0.rows.isEmpty }), !screens.isEmpty {
            screens[0].rows = current
        }
        screens += others
        if interval, !isInterval, !intervalAnswered { isInterval = true }
        if isInterval, self.repDistanceM == nil { self.repDistanceM = repDistanceM ?? inferredRepDistanceM }
        editedReps = nil
        restitch()
    }

    /// The rower's answer on Review: intervals (the rows are reps, only they count on the test
    /// leaderboards, never the total) or one continuous piece (the rows are its splits).
    /// Corrections to reps start again from what was read.
    mutating func setInterval(_ interval: Bool) {
        intervalAnswered = true
        guard interval != isInterval else { return }
        isInterval = interval
        if interval, repDistanceM == nil { repDistanceM = inferredRepDistanceM }
        editedReps = nil
        keptSplits500Ms = nil
        if !screens.isEmpty { restitch() }
    }

    /// The rep distance from the rows themselves when every row shares one (10 × 500m: 500), for a
    /// workout whose title didn't give it.
    var inferredRepDistanceM: Int? {
        MonitorParser.equalRepDistance(screens.flatMap(\.rows), totalDistanceM: readDistanceM ?? distanceM)
    }

    /// Puts the screens in workout order and joins their rows, each row kept once.
    mutating func restitch() {
        let order = ScreenOrder.order(screens.map { ScreenOrder.Screen(rows: $0.rows, takenAt: $0.takenAt) },
                                      isInterval: isInterval)
        screens = order.map { screens[$0] }
        let rows = NotepadRules.stitch(screens.map(\.rows))
        // The other kind's rows go: a piece switched between intervals and one piece keeps none.
        if isInterval { repRows = rows; splitRows = [] } else { splitRows = rows; repRows = [] }
        editedReps = nil
        keptSplits500Ms = nil
    }

    var isManual: Bool { screens.isEmpty }

    /// The split rows to post: only while the metres are still the ones read off the photo, since
    /// the rows are that distance's splits, and only when every split is there (they add up to the
    /// piece, or the last runs to its end). Fixing a misread time or changing the label keeps them.
    var postedSplitRowsMs: [Int]? {
        if let keptSplits500Ms, let readDistanceM, readDistanceM == distanceM { return keptSplits500Ms }
        guard let splitRowsMs, let readDistanceM, readDistanceM == distanceM, distanceM > 0,
              Self.splitRowsAreComplete(splitRows, distanceM: readDistanceM, timeMs: readTimeMs ?? 0)
        else { return nil }
        return splitRowsMs
    }

    /// A continuous piece's rows cover it all: their metres or times add up to the piece's, or the
    /// last row's running metres or time is the piece's (a timed piece's rows show the time so far).
    static func splitRowsAreComplete(_ rows: [MonitorRow], distanceM: Int, timeMs: Int) -> Bool {
        guard rows.count >= 2, rows.allSatisfy({ $0.splitMs != nil }) else { return false }
        let tolerance = 100 * rows.count
        let metres = rows.compactMap(\.distanceM)
        let times = rows.compactMap(\.timeMs)
        if metres.count == rows.count, distanceM > 0,
           metres.reduce(0, +) == distanceM || metres.last == distanceM { return true }
        if times.count == rows.count, timeMs > 0,
           abs(times.reduce(0, +) - timeMs) <= tolerance || abs((times.last ?? 0) - timeMs) <= 100 { return true }
        return false
    }

    // MARK: - Edited

    /// Whether the numbers posted differ from what the photos read (or, for a post being edited,
    /// differed already): the post and its leaderboard rows then say EDITED (user, 2026-12-11).
    /// A typed-in piece has no photo to differ from.
    var numbersEdited: Bool {
        guard !isManual else { return wasEdited }
        if wasAlreadyEdited { return true }
        if let readDistanceM, distanceM != readDistanceM { return true }
        if let readTimeMs, timeMs != readTimeMs { return true }
        if abs(rate - readRate) >= 0.05 { return true }
        if let editedReps, editedReps != readReps { return true }
        return false
    }

    // MARK: - Making one

    /// Builds a segment from one photo's OCR output. Any field with no
    /// reading defaults to 0 so the user has something to type over, and is
    /// flagged low-confidence alongside anything Vision was merely unsure
    /// about.
    init(label: SegmentLabel, photoJPEG: Data, fields: ParsedMonitorFields, takenAt: Date? = nil) {
        id = UUID()
        self.label = label

        var lowConfidence: Set<Field> = []
        var confidences: [Double] = []

        func resolve<Value>(_ field: MonitorField<Value>, _ key: Field, default defaultValue: Value) -> Value {
            confidences.append(field.confidence)
            if field.value == nil || field.confidence < 0.5 {
                lowConfidence.insert(key)
            }
            return field.value ?? defaultValue
        }

        distanceM = resolve(fields.distanceM, .distance, default: 0)
        timeMs = resolve(fields.elapsedTimeMs, .time, default: 0)
        splitMs = resolve(fields.splitMs, .split, default: 0)
        rate = resolve(fields.rate, .rate, default: 0)
        readRate = rate
        repDistanceM = fields.repDistanceM
        readDistanceM = fields.distanceM.value
        readTimeMs = fields.elapsedTimeMs.value
        totalReadDoesntAddUp = fields.totalDoesntAddUp
        isInterval = fields.isInterval
        let rows = (fields.isInterval ? fields.repRows : fields.splitRows) ?? []
        splitRows = fields.isInterval ? [] : rows
        repRows = fields.isInterval ? rows : []
        screens = [DraftScreen(photos: [DraftPhoto(jpeg: photoJPEG)], rows: rows, takenAt: takenAt)]

        // The average is derived from distance and time, never read, so it
        // can't be "low confidence" — nothing for the rower to check.
        lowConfidence.remove(.split)
        lowConfidenceFields = lowConfidence
        ocrConfidence = confidences.reduce(0, +) / Double(confidences.count)
        // The monitor's own split is not trusted: the average is always
        // derived from distance and time, so the three can never disagree.
        recomputeSplit()
    }

    /// A blank segment for "Enter session manually": no photo, nothing read.
    init(manualLabel label: SegmentLabel) {
        id = UUID()
        self.label = label
        screens = []
        distanceM = 0
        timeMs = 0
        splitMs = 0
        rate = 0
        readRate = 0
        ocrConfidence = 0
        lowConfidenceFields = []
    }

    /// A posted piece loaded back for editing: its numbers and reps as posted count as what was
    /// read, and its stored photos are one screen, in the order they were posted.
    init(editing posted: EditablePiece) {
        id = posted.id
        label = posted.label
        distanceM = posted.distanceM
        timeMs = posted.timeMs
        rate = posted.rate
        readRate = posted.rate
        splitMs = 0
        ocrConfidence = posted.ocrConfidence ?? 0
        lowConfidenceFields = []
        repDistanceM = posted.repDistanceM
        isInterval = posted.isInterval
        // Settled when it was posted; the switch shows instead of the question.
        intervalAnswered = true
        wasAlreadyEdited = posted.wasEdited && !posted.photos.isEmpty
        wasEdited = posted.wasEdited
        if posted.photos.isEmpty {
            screens = []
        } else {
            readDistanceM = posted.distanceM
            readTimeMs = posted.timeMs
            let rows = posted.isInterval ? posted.repRows : posted.splitRows
            repRows = posted.isInterval ? rows : []
            splitRows = posted.isInterval ? [] : rows
            screens = [DraftScreen(photos: posted.photos, rows: rows, takenAt: nil)]
            keptSplits500Ms = posted.splits500Ms
        }
        recomputeSplit()
    }

    // MARK: - Any two of distance, time and split give the third (decision 58)

    /// The time a split takes over a distance, to the tenth of a second: 1:45.0 over 2,000 m is
    /// 7:00.0.
    static func timeMs(splitMs: Int, distanceM: Int) -> Int {
        guard splitMs > 0, distanceM > 0 else { return 0 }
        return Int((Double(splitMs) * Double(distanceM) / 500 / 100).rounded()) * 100
    }

    /// The whole metres a split covers in a time: 2:00.0 for 30:00 is 7,500 m.
    static func distanceM(timeMs: Int, splitMs: Int) -> Int {
        guard timeMs > 0, splitMs > 0 else { return 0 }
        return Int((Double(timeMs) / Double(splitMs) * 500).rounded())
    }

    /// Average split (per 500 m), derived from distance and time — read-only in
    /// the UI ("Average /500m now read-only, auto-computed as distance/time
    /// change"). Zero until both are known.
    mutating func recomputeSplit() {
        guard distanceM > 0, timeMs > 0 else {
            splitMs = 0
            return
        }
        splitMs = Int((Double(timeMs) / (Double(distanceM) / 500)).rounded())
    }
}
