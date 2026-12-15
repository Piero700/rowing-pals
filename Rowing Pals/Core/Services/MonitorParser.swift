//
//  MonitorParser.swift
//  Rowing Pals
//

import CoreGraphics
import Foundation

/// One extracted field, with a confidence — nil `value` means nothing
/// plausible was found in that field's screen region at all.
nonisolated struct MonitorField<Value> {
    let value: Value?
    /// 0...1. 0 when `value` is nil. Review sheet low-confidence styling
    /// (task 10) reads this directly.
    let confidence: Double

    static var empty: Self { .init(value: nil, confidence: 0) }
}

nonisolated struct ParsedMonitorFields {
    let elapsedTimeMs: MonitorField<Int>
    let distanceM: MonitorField<Int>
    let splitMs: MonitorField<Int>
    let rate: MonitorField<Double>
    /// An interval workout's rep distance, from the screen's title ("8x500m/1:00r" → 500).
    /// Nil for a continuous piece or a timed-rep workout ("8x2:00/1:00r"). Decision 31.
    var repDistanceM: Int? = nil
    /// A continuous piece's split rows under the summary (a 2k's four 500m splits), each /500m;
    /// nil for an interval workout or when any row's split didn't read. Kept on the posted segment
    /// for the coach's test notepad (NP3).
    var splitRowsMs: [Int]? = nil
    /// The same rows as read (summary left out), kept so a next screen of the piece can be joined
    /// onto them. Set only when `splitRowsMs` is; nil for an interval workout.
    var splitRows: [MonitorRow]? = nil
    /// The title names an interval workout: a rep count ("3x12:00", "8x500m") or a rest
    /// ("/3:00r", as on "v3000m/3:00r"). Its rows are reps, not one piece's splits.
    var isIntervalWorkout = false
    /// An interval workout's reps as read off this screen, summary left out (decision 104): each
    /// rep counts on the test leaderboards on its own. Nil for a continuous piece.
    var repRows: [MonitorRow]? = nil
    /// The summary row's time, metres and split can't all be right: one was misread.
    var totalDoesntAddUp = false

    /// Whether the screen shows an interval workout: a rep count or rest in the title, or a rep
    /// distance read from it.
    var isInterval: Bool { isIntervalWorkout || repDistanceM != nil }

    /// Whether all four fields extracted successfully — the task 09
    /// pass/fail bar is "all four fields correctly", not partial credit.
    var hasAllFields: Bool {
        elapsedTimeMs.value != nil && distanceM.value != nil && splitMs.value != nil && rate.value != nil
    }

    /// Whether this photo shows an erg monitor at all — decides, without
    /// asking, if an added photo becomes a piece or an environment photo
    /// (docs/design/v2-decisions.md #9). Two of the four readings is enough:
    /// the parser only returns values once it has found the monitor's table
    /// header, so a non-monitor photo yields none, while glare on one or two
    /// digits shouldn't demote a real monitor photo.
    var looksLikeMonitor: Bool {
        [elapsedTimeMs.value != nil, distanceM.value != nil, splitMs.value != nil, rate.value != nil]
            .filter { $0 }.count >= 2
    }
}

/// Maps OCR observations to the four PM5 fields using the real "View
/// Detail" log screen layout (confirmed against 16 real monitor photos in
/// docs/ocr-samples/) — NOT the live "Just Row" 2×2 grid this originally
/// assumed before real samples existed.
///
/// That screen is a table: a header row (`time  meter  /500m  s/m`), then
/// one data row per piece/interval, starting with the summary/total row
/// immediately below the header. This finds that header row, then reads
/// the summary row directly beneath it.
///
/// Column *text* is unreliable — Vision sometimes merges header words into
/// one observation, sometimes splits them, and misreads "/500m" as
/// "1500m". Column *order* is not: across every real sample, time sits
/// left of meter, which sits left of split, which sits left of rate. This
/// classifies each row's values by shape (does it contain a colon?) and
/// then by left-to-right position within its shape group, rather than by
/// matching header text to data.
///
/// When the summary row doesn't read as two of each shape (a dim screen
/// loses the colon from "5:21.7"), the row is read field by field against
/// column positions taken from a clean interval row below it, so the fields
/// that did read survive. See `readByColumn`.
///
/// Pure computation — no UI/actor state involved — so `nonisolated`
/// regardless of this module's default @MainActor isolation.
nonisolated enum MonitorParser {
    /// A single value read off the screen, with enough position info to
    /// sort it against the other values in its row.
    struct Candidate {
        let text: String
        let x: CGFloat
        let confidence: Float
        /// The observation it was read in, which may hold other values too.
        let box: CGRect
    }

    static func parse(_ observations: [RecognizedTextObservation]) -> ParsedMonitorFields {
        let rows = clusterRows(observations)

        guard let headerIndex = rows.firstIndex(where: isHeaderRow) else { return allEmpty }

        // The summary/total row is the first row below the header — not
        // just any row containing four numbers, since per-split rows
        // further down the table look identical in shape.
        let tableRows = Array(rows[(headerIndex + 1)...])
        guard let summaryIndex = tableRows.firstIndex(where: { candidates(in: $0).count >= 4 }) else {
            return allEmpty
        }

        let all = candidates(in: tableRows[summaryIndex])
        let rowsBelow = tableRows[(summaryIndex + 1)...]

        let time: MonitorField<Int>
        let distance: MonitorField<Int>
        let split: MonitorField<Int>
        let rate: MonitorField<Double>
        // Time and split are both M:SS.d-shaped — only their column
        // (left/right of each other) tells them apart. Same for meter and
        // rate, both plain digits.
        let (durations, numbers) = withoutHeartRate(byShape(all))
        if durations.count == 2, numbers.count == 2 {
            time = field(durations[0], parse: parseDurationMs)
            distance = field(numbers[0], parse: parseDistanceM)
            split = field(durations[1], parse: parseDurationMs)
            rate = field(numbers[1], parse: parseRate)
        } else if let columns = columnCentres(from: rowsBelow) {
            // The summary row didn't come out as two of each shape (a colon
            // lost on a dim screen: "5:21.7" read as "5217"). Read it field by
            // field instead, keeping whatever is still readable.
            (time, distance, split, rate) = readByColumn(all, columns: columns)
        } else {
            return allEmpty
        }

        // The workout title sits above the table: "8x500m/1:00r" on an interval workout.
        let title = rows[..<headerIndex].flatMap { $0 }.map(\.text).joined(separator: " ")
        let rowNumbers = rowsBelow.flatMap { byShape(candidates(in: $0)).numbers }.compactMap { parseDistanceM($0.text) }

        return ParsedMonitorFields(
            elapsedTimeMs: time,
            distanceM: distance,
            splitMs: split,
            rate: rate,
            repDistanceM: repDistance(fromTitle: title)
                ?? repDistance(fromAmbiguousTitle: title, totalDistanceM: distance.value, rowNumbers: rowNumbers),
            // A rest row under the reps ("r50", "r3:00 15") is only ever on an interval workout, so it
            // tells one apart even when the title didn't read (user, 2026-12-13: "r700").
            isIntervalWorkout: isIntervalTitle(title) || rowsBelow.contains(where: isRestRow),
            totalDoesntAddUp: rowsThatDontAddUp(observations).contains(headerIndex + 1 + summaryIndex)
        )
    }

    /// A rest row: "r" then the rest's metres or time ("r50", "r621", "r3:00  15", "r :20"), as the
    /// monitor shows under an interval workout's reps and at the foot of its list. A continuous piece
    /// never has one.
    private static func isRestRow(_ row: [RecognizedTextObservation]) -> Bool {
        let text = row.sorted { $0.boundingBox.minX < $1.boundingBox.minX }.map(\.text).joined(separator: " ")
        return isRestText(text)
    }

    static func isRestText(_ text: String) -> Bool {
        text.trimmingCharacters(in: .whitespaces).range(of: #"^[rR]\s*:?\d"#, options: .regularExpression) != nil
    }

    /// Fields read off one screen, made an interval workout when its rows show reps even though the
    /// title didn't read and no rest row is on it: two or more rows of the same metres, their times
    /// alike (a timed piece's running time doubles and more), the total a whole number of them, and
    /// more metres in the total than on the screen. A continuous distance piece's metres run up
    /// (500, 1000, 1500), and one whose list fits on the screen would show the workout's rest row
    /// if it were intervals. An interval workout with no rep distance from its title gets it from
    /// such rows, so the reps can be counted (10 × 500m: ten).
    static func withRepsFromRows(_ fields: ParsedMonitorFields, rows: [MonitorRow]) -> ParsedMonitorFields {
        var fields = fields
        let total = fields.distanceM.value ?? 0
        let repDistance = equalRepDistance(rows.filter { !$0.isSummary }, totalDistanceM: total)
        if !fields.isInterval, let repDistance {
            let onScreen = rows.filter { !$0.isSummary }.count * repDistance
            if onScreen < total, timesAreAlike(rows.filter { !$0.isSummary }) {
                fields.isIntervalWorkout = true
            }
        }
        if fields.isInterval, fields.repDistanceM == nil, let repDistance {
            fields.repDistanceM = repDistance
        }
        return fields
    }

    /// The one distance every row shares, when there are two or more rows and the total is a whole
    /// number (two or more) of it.
    static func equalRepDistance(_ rows: [MonitorRow], totalDistanceM: Int) -> Int? {
        let metres = rows.compactMap(\.distanceM)
        guard rows.count >= 2, metres.count == rows.count, let first = metres.first, first > 0,
              metres.allSatisfy({ $0 == first }), totalDistanceM > 0,
              totalDistanceM % first == 0, totalDistanceM / first >= 2
        else { return nil }
        return first
    }

    /// Reps' times are alike; a timed piece's running time is not (5:00, 10:00, 15:00).
    private static func timesAreAlike(_ rows: [MonitorRow]) -> Bool {
        let times = rows.compactMap(\.timeMs)
        guard times.count == rows.count, let low = times.min(), let high = times.max(), low > 0 else { return false }
        return Double(high) < Double(low) * 1.5
    }

    /// Every row of the results table, for the coach notepad's scan (decision 96, phase NP2): the
    /// summary row first (`isSummary`, read exactly as `parse` reads it), then each interval below
    /// it, top to bottom. A row counts when it reads as two durations and two numbers, or, on a dim
    /// screen, field by field against the columns of a clean row; anything else under the table —
    /// a rest row such as "r50", a stray word — is left out. A small whole number left of the time
    /// is the row's number. Empty when there's no table header on the photo.
    static func intervalRows(_ observations: [RecognizedTextObservation]) -> [MonitorRow] {
        let rows = clusterRows(observations)
        guard let headerIndex = rows.firstIndex(where: isHeaderRow) else { return [] }
        let tableRows = Array(rows[(headerIndex + 1)...])
        guard let summaryIndex = tableRows.firstIndex(where: { candidates(in: $0).count >= 4 }) else { return [] }

        let summary = parse(observations)
        let doubtful = rowsThatDontAddUp(observations)
        var result = [MonitorRow(
            timeMs: summary.elapsedTimeMs.value,
            distanceM: summary.distanceM.value,
            splitMs: summary.splitMs.value,
            rate: summary.rate.value.map { Int($0) },
            isSummary: true,
            doesntAddUp: summary.totalDoesntAddUp
        )]

        let rowsBelow = tableRows[(summaryIndex + 1)...]
        let columns = columnCentres(from: rowsBelow)
        for (index, row) in zip(rowsBelow.indices, rowsBelow) {
            if var interval = intervalRow(candidates(in: row), columns: columns) {
                // Judged on what was read: a split changed to match its time (`correctedSplit`) adds
                // up now, but the time may be the misread one.
                interval.doesntAddUp = doubtful.contains(headerIndex + 1 + index)
                result.append(interval)
            }
        }
        return result
    }

    /// A continuous piece's split rows, from `intervalRows`: every row under the summary, in order,
    /// as /500m splits. Nil unless there are 2 to 100 of them and every one has a split, since a
    /// list with a gap would put a split against the wrong distance.
    static func splitRows(_ rows: [MonitorRow]) -> [Int]? {
        let splits = rows.filter { !$0.isSummary }.map(\.splitMs)
        guard (2...100).contains(splits.count), splits.allSatisfy({ $0 != nil }) else { return nil }
        let values = splits.compactMap { $0 }
        return values.allSatisfy { (30_000...600_000).contains($0) } ? values : nil
    }

    /// One interval row, or nil when it isn't one (a rest row, a word, too little to read).
    private static func intervalRow(_ all: [Candidate], columns: [CGFloat]?) -> MonitorRow? {
        var (durations, numbers) = withoutHeartRate(byShape(all))
        // A row number sits left of the time; take it off before reading the four columns.
        var number: Int?
        var numberCandidate: Candidate?
        if numbers.count == 3, let first = numbers.first, let time = durations.first, first.x < time.x,
           first.text.allSatisfy(\.isNumber), let value = Int(first.text), (1...99).contains(value) {
            number = value
            numberCandidate = first
            numbers.removeFirst()
        }
        if durations.count == 2, numbers.count == 2 {
            let time = field(durations[0], parse: parseDurationMs)
            let split = field(durations[1], parse: parseDurationMs)
            let row = MonitorRow(
                timeMs: time.value,
                distanceM: parseDistanceM(numbers[0].text),
                splitMs: split.value,
                rate: parseRate(numbers[1].text).map { Int($0) },
                number: number
            )
            return correctedSplit(row, timeConfidence: time.confidence, splitConfidence: split.confidence)
        }
        // A dim row, or one where a reading is missing (no rate, no metres): read it column by
        // column. A time and a split are enough to keep it, since the split is what the notepad
        // shows and the coach can add the rest.
        guard let columns, all.count >= 2 else { return nil }
        let remaining = all.filter { candidate in
            guard let numberCandidate else { return true }
            return candidate.x != numberCandidate.x || candidate.text != numberCandidate.text
        }
        let (time, distance, split, rate) = readByColumn(remaining, columns: columns)
        guard split.value != nil else { return nil }
        let row = MonitorRow(timeMs: time.value, distanceM: distance.value, splitMs: split.value,
                             rate: rate.value.map { Int($0) }, number: number)
        return correctedSplit(row, timeConfidence: time.confidence, splitConfidence: split.confidence)
    }

    /// A split whose tenth was misread ("1:47.9" as "1:47.0"; seen on four sample photos, always
    /// the split, while the time beside it read right), put back from the time and metres: the
    /// monitor works the split out as time ÷ (metres ÷ 500), truncated to the tenth. Only the tenth
    /// is ever changed — the worked-out split must have the same minutes and seconds — and only
    /// when Vision wasn't surer of the split than of the time, so a misread time can't drag a right
    /// split with it. A row that already adds up is left alone.
    private static func correctedSplit(_ row: MonitorRow, timeConfidence: Double, splitConfidence: Double) -> MonitorRow {
        guard !row.addsUp, let timeMs = row.timeMs, let distanceM = row.distanceM, let splitMs = row.splitMs,
              distanceM > 0, splitConfidence <= timeConfidence
        else { return row }
        let workedOut = (timeMs * 500 / distanceM) / 100 * 100
        guard workedOut / 1000 == splitMs / 1000 else { return row }
        var corrected = row
        corrected.splitMs = workedOut
        return corrected.addsUp ? corrected : row
    }

    /// A row's colon-shaped values (time, split) and plain-digit values (meter, rate), each
    /// sorted left to right.
    static func byShape(_ candidates: [Candidate]) -> (durations: [Candidate], numbers: [Candidate]) {
        let durations = candidates.filter { $0.text.contains(":") }.sorted { $0.x < $1.x }
        let numbers = candidates.filter { !$0.text.contains(":") && $0.text.contains { $0.isNumber } }.sorted { $0.x < $1.x }
        return (durations, numbers)
    }

    /// A row's values without the heart rate. A rower wearing a heart-rate strap gets a fifth column
    /// (♥) right of s/m on every row of View Detail (user's photos, 2026-12-11): read as a plain
    /// number it made three numbers where the parser wanted two, so the whole screen read as
    /// nothing, or the heart rate was taken for the rate. Two numbers right of the split are
    /// therefore rate then heart rate, and the right one goes. A row number left of the time isn't
    /// touched; `intervalRow` takes that off itself.
    private static func withoutHeartRate(
        _ row: (durations: [Candidate], numbers: [Candidate])
    ) -> (durations: [Candidate], numbers: [Candidate]) {
        guard row.durations.count == 2 else { return row }
        let splitX = row.durations[1].x
        // Whole numbers only: a split's tenths read on their own (".9" beside "1:47", IMG_0866) sits
        // right of the split too, and must not make a rate look like a heart rate.
        let afterSplit = row.numbers.filter { $0.x > splitX && $0.text.allSatisfy(\.isNumber) }
        if afterSplit.count == 2, let heartRate = afterSplit.last {
            return (row.durations, row.numbers.filter { $0.x != heartRate.x || $0.text != heartRate.text })
        }
        // Rate and heart rate read as one number with no gap ("21138": 21 s/m, 138 bpm).
        if afterSplit.count == 1, let glued = afterSplit.first, let rate = rateBeforeHeartRate(glued.text) {
            let kept = row.numbers.map { candidate in
                candidate.x == glued.x && candidate.text == glued.text
                    ? Candidate(text: rate, x: candidate.x, confidence: candidate.confidence, box: candidate.box)
                    : candidate
            }
            return (row.durations, kept)
        }
        // Only a heart rate, no rate (a last few seconds' row: "30:06.6 15 3:40.0 142"). No stroke
        // rate goes past 70, so a lone number above that is the heart rate.
        if afterSplit.count == 1, let lone = afterSplit.first, lone.text.allSatisfy(\.isNumber),
           let value = Int(lone.text), value > 70 {
            return (row.durations, row.numbers.filter { $0.x != lone.x || $0.text != lone.text })
        }
        return row
    }

    /// "21138" → "21": a two-digit rate with a two- or three-digit heart rate glued on. Only when
    /// both halves are believable (rate 10–60, heart rate 40–230), since a real rate is never more
    /// than two digits.
    static func rateBeforeHeartRate(_ text: String) -> String? {
        guard (4...5).contains(text.count), text.allSatisfy(\.isNumber),
              let rate = Int(text.prefix(2)), (10...60).contains(rate),
              let heartRate = Int(text.dropFirst(2)), (40...230).contains(heartRate)
        else { return nil }
        return String(text.prefix(2))
    }

    /// The x of the time, meter, split and rate columns, from the first interval row under the
    /// summary that reads cleanly as two durations and two numbers. Nil when there's none (a
    /// one-row table), and then a damaged summary row can't be placed column by column. When the
    /// rows carry a heart rate (see `withoutHeartRate`) its x comes fifth, so a reading in that
    /// column is set aside rather than taken for the rate.
    private static func columnCentres(from rows: ArraySlice<[RecognizedTextObservation]>) -> [CGFloat]? {
        for row in rows {
            let read = byShape(candidates(in: row))
            let (durations, numbers) = withoutHeartRate(read)
            if durations.count == 2, numbers.count == 2 {
                var columns = [durations[0].x, numbers[0].x, durations[1].x, numbers[1].x]
                if let heartRate = read.numbers.first(where: { candidate in
                    !numbers.contains { $0.x == candidate.x && $0.text == candidate.text }
                }) {
                    columns.append(heartRate.x)
                }
                return columns
            }
        }
        return nil
    }

    /// Reads a summary row field by field: each value goes to the column it sits nearest (a fifth,
    /// heart-rate column only soaks up the heart rate, which is never kept), and a
    /// field is only kept if its value has that column's shape (a colon for time and split, plain
    /// digits for meter and rate). A time that lost its colon is recovered only if it agrees with
    /// split × distance — see `recoveredTimeMs`.
    private static func readByColumn(
        _ candidates: [Candidate],
        columns: [CGFloat]
    ) -> (MonitorField<Int>, MonitorField<Int>, MonitorField<Int>, MonitorField<Double>) {
        var byColumn: [Int: Candidate] = [:]
        for candidate in candidates {
            guard let column = columns.indices.min(by: { abs(columns[$0] - candidate.x) < abs(columns[$1] - candidate.x) })
            else { continue }
            if let existing = byColumn[column], abs(columns[column] - existing.x) <= abs(columns[column] - candidate.x) {
                continue
            }
            byColumn[column] = candidate
        }

        func shaped(_ column: Int, colon: Bool) -> Candidate? {
            guard let candidate = byColumn[column], candidate.text.contains(":") == colon else { return nil }
            return candidate
        }

        let distance = shaped(1, colon: false).map { field($0, parse: parseDistanceM) } ?? .empty
        let split = shaped(2, colon: true).map { field($0, parse: parseDurationMs) } ?? .empty
        let rate = shaped(3, colon: false).map { field($0, parse: parseRate) } ?? .empty

        var time = shaped(0, colon: true).map { field($0, parse: parseDurationMs) } ?? .empty
        if time.value == nil,
           let unshaped = shaped(0, colon: false),
           let splitMs = split.value,
           let distanceM = distance.value,
           let recovered = recoveredTimeMs(fromDigits: unshaped.text, splitMs: splitMs, distanceM: distanceM) {
            time = MonitorField(value: recovered, confidence: recoveredConfidence)
        }
        return (time, distance, split, rate)
    }

    /// Below the Review sheet's 0.5 low-confidence line, so a time rebuilt from a colon-less
    /// reading is always highlighted for the rower to check.
    static let recoveredConfidence = 0.4

    /// A summary time Vision read without its colon and decimal point ("5:21.7" as "5217"), put
    /// back together as [H]MM:SS.d and kept only if it agrees with split × distance ÷ 500.
    ///
    /// The monitor truncates the split to the tenth, so the real time is never under split ×
    /// distance ÷ 500 and at most 0.1 s per 500 m over it (true of all 16 sample photos), plus
    /// 0.1 s for the time's own tenths. That pins the minutes and seconds exactly; a misread
    /// digit falls outside the window and leaves the time empty rather than guessed.
    static func recoveredTimeMs(fromDigits text: String, splitMs: Int, distanceM: Int) -> Int? {
        let digits = text.filter { $0.isNumber }
        guard digits.count == text.filter({ !$0.isWhitespace && $0 != "." && $0 != "," }).count,
              (4...6).contains(digits.count),
              let value = Int(digits), splitMs > 0, distanceM > 0
        else { return nil }

        let tenths = value % 10
        let seconds = (value / 10) % 100
        let minutesAndHours = value / 1000
        let hours = digits.count == 6 ? minutesAndHours / 100 : 0
        let minutes = digits.count == 6 ? minutesAndHours % 100 : minutesAndHours
        guard seconds < 60, digits.count < 6 || minutes < 60 else { return nil }
        let timeMs = ((hours * 3600 + minutes * 60 + seconds) * 1000) + tenths * 100

        let predictedMs = splitMs * distanceM / 500
        let allowance = 100 * distanceM / 500 + 100
        guard (predictedMs - 100...predictedMs + allowance).contains(timeMs) else { return nil }
        return timeMs
    }

    /// Whether a title names an interval workout: "3x12:00/3:00r", "8x500m/1:00r", "v3000m/3:00r".
    /// A single piece's title is a distance or a time ("2000m", "1:00:03").
    static func isIntervalTitle(_ title: String) -> Bool {
        title.range(of: #"\d\s*[xX×]\s*:?\d|/\s*\d*:\d{2}\s*r"#, options: .regularExpression) != nil
    }

    /// The rep distance when the title's "x" was misread as a zero — the PM3's small "x" in
    /// "20x500m/:20r" comes out as "200500m/:20r". Splits the digits as count + "0" + distance and
    /// keeps a reading only if the table backs it: count × distance is the summary's total, or the
    /// distance shows up in at least two interval rows (a per-rep meter column). Exactly one reading
    /// must pass, otherwise nil.
    static func repDistance(fromAmbiguousTitle title: String, totalDistanceM: Int?, rowNumbers: [Int]) -> Int? {
        guard let regex = try? NSRegularExpression(pattern: #"(?<![\d])(\d{5,7})\s*m"#) else { return nil }
        let range = NSRange(title.startIndex..., in: title)
        var readings: Set<Int> = []
        for match in regex.matches(in: title, range: range) {
            guard let digitsRange = Range(match.range(at: 1), in: title) else { continue }
            let digits = Array(title[digitsRange])
            for countLength in 1...2 where countLength + 1 < digits.count {
                let distanceDigits = digits[(countLength + 1)...]
                guard digits[countLength] == "0",
                      distanceDigits.first != "0",
                      let count = Int(String(digits[..<countLength])), count >= 2,
                      let distance = Int(String(distanceDigits)), (100...10_000).contains(distance)
                else { continue }
                let matchesTotal = totalDistanceM == count * distance
                let matchesRows = rowNumbers.filter { $0 == distance }.count >= 2
                if matchesTotal || matchesRows { readings.insert(distance) }
            }
        }
        return readings.count == 1 ? readings.first : nil
    }

    /// The rep distance of a fixed-distance interval workout, from its PM5 title: a rep
    /// count, an "x", and a distance in metres — "8x500m/1:00r", "4 x 1000m", "3×2000m".
    /// Nil for anything else, including timed reps ("8x2:00/1:00r") and single pieces ("2000m").
    static func repDistance(fromTitle title: String) -> Int? {
        let pattern = #"(?<![\d])(\d{1,2})\s*[xX×]\s*(\d{1,2},?\d{3}|\d{3,5})\s*m"#
        guard let regex = try? NSRegularExpression(pattern: pattern) else { return nil }
        let range = NSRange(title.startIndex..., in: title)
        guard let match = regex.firstMatch(in: title, range: range),
              let countRange = Range(match.range(at: 1), in: title),
              let distanceRange = Range(match.range(at: 2), in: title),
              let count = Int(title[countRange]), count >= 2,
              let distance = Int(title[distanceRange].replacingOccurrences(of: ",", with: "")),
              (100...10_000).contains(distance)
        else { return nil }
        return distance
    }

    private static var allEmpty: ParsedMonitorFields {
        ParsedMonitorFields(elapsedTimeMs: .empty, distanceM: .empty, splitMs: .empty, rate: .empty)
    }

    /// The real header row always carries "meter" as a column label, and
    /// nothing else on the screen does — titles show a bare distance like
    /// "1500m", never the word "meter". Deliberately doesn't also require
    /// "time": on a blurry photo Vision read that word as "ume" (dropped
    /// the leading "t"), while "meter" still came through clean, so
    /// requiring both would have missed the row entirely.
    static func isHeaderRow(_ row: [RecognizedTextObservation]) -> Bool {
        row.contains { $0.text.lowercased().contains("meter") }
    }

    /// Groups observations into visual rows by y-position. Vision gives
    /// each word its own observation with slightly different y even within
    /// one printed line (seen up to ~0.004 apart in real samples); real
    /// rows in the table are reliably >0.02 apart. 0.015 sits between them.
    static func clusterRows(_ observations: [RecognizedTextObservation]) -> [[RecognizedTextObservation]] {
        let sorted = observations.sorted { $0.boundingBox.midY > $1.boundingBox.midY }
        var rows: [[RecognizedTextObservation]] = []
        for observation in sorted {
            if let lastIndex = rows.indices.last,
               let anchor = rows[lastIndex].first,
               abs(anchor.boundingBox.midY - observation.boundingBox.midY) <= 0.015 {
                rows[lastIndex].append(observation)
            } else {
                rows.append([observation])
            }
        }
        return rows
    }

    /// Splits each observation on whitespace before sorting by x. Needed
    /// because Vision sometimes reads two adjacent columns as a single
    /// observation — e.g. split and rate glued together as "1:54.3 19" on
    /// interval workout photos, or with no space at all ("1:47.221"; see
    /// `splitMergedSplitAndRate`). Each part's x is placed by where its
    /// characters sit in the observation's box, so a merged split and rate
    /// each land near their own column, not both at the box's middle.
    static func candidates(in row: [RecognizedTextObservation]) -> [Candidate] {
        row.flatMap { observation -> [Candidate] in
            let text = observation.text
            let length = CGFloat(max(text.count, 1))
            let box = observation.boundingBox
            return text.split(separator: " ").flatMap { part -> [Candidate] in
                let start = text.distance(from: text.startIndex, to: part.startIndex)
                var offset = start
                return splitMergedSplitAndRate(String(part)).map { piece in
                    let centre = CGFloat(offset) + CGFloat(piece.count) / 2
                    offset += piece.count
                    return Candidate(text: piece, x: box.minX + box.width * centre / length, confidence: observation.confidence, box: box)
                }
            }
        }
    }

    /// "1:47.221" → ["1:47.2", "21"]: a split (always exactly one tenths
    /// digit) with the rate glued straight on, as Vision reads them when
    /// the gap between the two columns is lost. A real duration never has
    /// more than one digit after its decimal point, so this can't cut one.
    static func splitMergedSplitAndRate(_ token: String) -> [String] {
        guard let regex = try? NSRegularExpression(pattern: #"^(\d{0,2}:\d{2}[.,]\d)r?(\d{2})$"#),
              let match = regex.firstMatch(in: token, range: NSRange(token.startIndex..., in: token)),
              let splitRange = Range(match.range(at: 1), in: token),
              let rateRange = Range(match.range(at: 2), in: token)
        else { return [token] }
        return [String(token[splitRange]), String(token[rateRange])]
    }

    private static func field<Value>(_ candidate: Candidate, parse: (String) -> Value?) -> MonitorField<Value> {
        guard let value = parse(candidate.text) else { return .empty }
        return MonitorField(value: value, confidence: Double(candidate.confidence))
    }

    /// "8:33.2" (M:SS.d), "1:04:50" (H:MM:SS), or ":40.7" (SS.d with no
    /// leading minutes digit — real PM5 photos produce this under a
    /// minute). Both elapsed time and /500m split use this — position
    /// tells them apart, not format.
    ///
    /// Real photos also show "1:19,0" alongside "1:19.0" for what is
    /// unmistakably the same on-screen value (duplicate reflected rows
    /// with identical everything else) — Vision misreads the decimal
    /// point as a comma often enough that both must be accepted.
    ///
    /// The point can also go missing altogether: iOS 27.2 reads "1:41.7" as "1:417" (three sample
    /// photos, 2026-12-15). The monitor always prints two digits of seconds, so a third is the
    /// tenth. Seconds of 60 or more are a misread, never a value.
    static func parseDurationMs(_ text: String) -> Int? {
        let cleaned = text.trimmingCharacters(in: .whitespaces).replacingOccurrences(of: ",", with: ".")
        // `omittingEmptySubsequences: false` keeps the empty component
        // before a leading colon, so ":40.7" parses as 2 parts ("", "40.7")
        // rather than collapsing to 1 and falling through to nil.
        let parts = cleaned.split(separator: ":", omittingEmptySubsequences: false)
        guard (2...3).contains(parts.count), let last = parts.last, let secondsMs = parseSecondsMs(last) else { return nil }

        if parts.count == 3 {
            guard let hours = Int(parts[0]), let minutes = Int(parts[1]), minutes < 60 else { return nil }
            return (hours * 3600 + minutes * 60) * 1000 + secondsMs
        }
        if parts[0].isEmpty { return secondsMs }
        guard let minutes = Int(parts[0]) else { return nil }
        return minutes * 60_000 + secondsMs
    }

    /// "41.7", "41" or "417" → 41.7 s, 41 s, 41.7 s.
    private static func parseSecondsMs(_ text: Substring) -> Int? {
        let parts = text.split(separator: ".")
        guard var digits = parts.first, parts.count <= 2 else { return nil }
        var tenth = parts.count == 2 ? parts[1] : "0"
        if parts.count == 1, digits.count == 3 {
            tenth = digits.suffix(1)
            digits = digits.prefix(2)
        }
        guard let seconds = Int(digits), (0..<60).contains(seconds), tenth.count == 1 else { return nil }
        return seconds * 1000 + (Int(tenth) ?? 0) * 100
    }

    /// "16,000" or "16000" → metres. The comma here is a thousands
    /// separator (unlike the decimal comma in duration fields above) —
    /// stripping to digits-only handles both spellings identically.
    static func parseDistanceM(_ text: String) -> Int? {
        let digitsOnly = text.filter { $0.isNumber }
        guard !digitsOnly.isEmpty else { return nil }
        return Int(digitsOnly)
    }

    /// "r19" or "19" → strokes per minute.
    private static func parseRate(_ text: String) -> Double? {
        let digitsOnly = text.filter { $0.isNumber }
        guard !digitsOnly.isEmpty else { return nil }
        return Double(digitsOnly)
    }
}
