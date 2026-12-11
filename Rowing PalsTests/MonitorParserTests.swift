//
//  MonitorParserTests.swift
//  Rowing PalsTests
//

import Testing
import UIKit
@testable import Rowing_Pals

/// Runs the real OCR + parsing pipeline over every image in
/// docs/ocr-samples/ and prints what it extracted, per task 09's verify
/// step. Reads directly from that folder on disk (not bundled as test
/// resources) so adding a photo there doesn't need an Xcode project change.
struct MonitorParserTests {
    private static let sampleImageExtensions: Set<String> = ["jpg", "jpeg", "png", "heic"]

    private static var samplesURL: URL {
        URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent() // MonitorParserTests.swift
            .deletingLastPathComponent() // Rowing PalsTests/
            .appendingPathComponent("docs/ocr-samples")
    }

    private static var sampleImageURLs: [URL] {
        ((try? FileManager.default.contentsOfDirectory(at: samplesURL, includingPropertiesForKeys: nil)) ?? [])
            .filter { sampleImageExtensions.contains($0.pathExtension.lowercased()) }
            .sorted { $0.lastPathComponent < $1.lastPathComponent }
    }

    @Test func parsesSampleMonitorPhotos() async throws {
        let imageURLs = Self.sampleImageURLs

        guard !imageURLs.isEmpty else {
            print("No sample images in docs/ocr-samples/ yet — see its README. Nothing to verify until real PM5 photos are added.")
            return
        }

        var allFourCount = 0
        var report = ""
        for url in imageURLs {
            guard let image = UIImage(contentsOfFile: url.path) else {
                report += "\(url.lastPathComponent): couldn't load as an image\n"
                continue
            }

            let observations = try await OCRService.recognizeText(in: image)
            let fields = MonitorParser.parse(observations)

            report += """
            \(url.lastPathComponent):
              time:     \(describe(fields.elapsedTimeMs))
              distance: \(describe(fields.distanceM))
              split:    \(describe(fields.splitMs))
              rate:     \(describe(fields.rate))

            """

            if fields.hasAllFields { allFourCount += 1 }
        }

        let percentage = Double(allFourCount) / Double(imageURLs.count) * 100
        report += "\n\(allFourCount)/\(imageURLs.count) images (\(String(format: "%.0f", percentage))%) produced all four fields.\n"

        // xcresulttool in this environment doesn't surface Swift Testing's
        // captured console output, so the report also goes to a file —
        // see MonitorParser.swift's doc comment for why this test exists.
        try? report.write(toFile: "/tmp/monitor_parser_report.txt", atomically: true, encoding: .utf8)
        print(report)

        #expect(!imageURLs.isEmpty, "Add real PM5 photos to docs/ocr-samples/ to actually exercise the parser.")
    }

    private func describe<Value>(_ field: MonitorField<Value>) -> String {
        guard let value = field.value else { return "— (no reading)" }
        return "\(value) (confidence \(String(format: "%.2f", field.confidence)))"
    }

    // MARK: - Damaged summary rows (IMG_0647)

    /// One Vision observation centred at (x, y), as OCRService returns them (y up).
    private static func observation(_ text: String, x: CGFloat, y: CGFloat, width: CGFloat = 0.05) -> RecognizedTextObservation {
        RecognizedTextObservation(
            text: text,
            boundingBox: CGRect(x: x - width / 2, y: y - 0.005, width: width, height: 0.01),
            confidence: 1
        )
    }

    /// The View Detail table from IMG_0647 as the simulator's Vision reads it: header, then the
    /// summary row, then two clean 300 m split rows that give the column positions.
    private static func table(summary: [RecognizedTextObservation], title: String = "1500m") -> [RecognizedTextObservation] {
        [
            observation(title, x: 0.29, y: 0.645),
            observation("ume", x: 0.326, y: 0.611),
            observation("meter", x: 0.384, y: 0.611),
            observation("1500m", x: 0.449, y: 0.611),
        ] + summary + [
            observation("1:07.5", x: 0.318, y: 0.575),
            observation("300", x: 0.394, y: 0.575),
            observation("1:52.5", x: 0.451, y: 0.575),
            observation("20", x: 0.500, y: 0.575, width: 0.023),
            observation("1:05.5", x: 0.317, y: 0.558),
            observation("600", x: 0.394, y: 0.558),
            observation("1:49.1", x: 0.450, y: 0.558),
            observation("21", x: 0.499, y: 0.558, width: 0.025),
        ]
    }

    // MARK: - Heart-rate column (user's photos, 2026-12-11: HR-0001, HR-0002)

    /// HR-0001's View Detail as Vision reads it: a fifth column, heart rate, right of s/m on every
    /// row, often glued to the rate in one observation ("17 137").
    private static func heartRateTable(lastRow: [RecognizedTextObservation]) -> [RecognizedTextObservation] {
        [
            observation("30:06", x: 0.228, y: 0.705),
            observation("tirne meter", x: 0.357, y: 0.648, width: 0.188),
            observation("1500m", x: 0.491, y: 0.648, width: 0.091),
            observation("30:06.6", x: 0.273, y: 0.617, width: 0.099),
            observation("6526", x: 0.402, y: 0.617, width: 0.081),
            observation("2:18.4", x: 0.491, y: 0.616, width: 0.091),
            observation("17 137", x: 0.599, y: 0.618, width: 0.099),
            observation("5:00.0", x: 0.283, y: 0.586, width: 0.086),
            observation("1076", x: 0.400, y: 0.586, width: 0.066),
            observation("2:19.4", x: 0.492, y: 0.586, width: 0.089),
            observation("17 135", x: 0.603, y: 0.587, width: 0.092),
            observation("10:00.0", x: 0.277, y: 0.560, width: 0.097),
            observation("1065", x: 0.400, y: 0.561, width: 0.065),
            observation("2:20.8", x: 0.492, y: 0.561, width: 0.086),
            observation("16 129", x: 0.602, y: 0.561, width: 0.089),
        ] + lastRow
    }

    @Test func readsEveryFieldWhenTheMonitorShowsAHeartRate() {
        // Every row has a heart rate, so no row is "clean" in the old four-column sense: this read
        // as nothing at all, which is why the photo showed no metres on Review.
        let fields = MonitorParser.parse(Self.heartRateTable(lastRow: []))

        #expect(fields.elapsedTimeMs.value == 1_806_600)
        #expect(fields.distanceM.value == 6526)
        #expect(fields.splitMs.value == 138_400)
        #expect(fields.rate.value == 17)
        #expect(fields.looksLikeMonitor)
    }

    @Test func neverTakesTheHeartRateForTheRate() {
        // The last row has no rate, only a heart rate (142). It used to set the columns, and the
        // summary's heart rate (137) was then read as its rate.
        let lastRow = [
            Self.observation("30:06.6", x: 0.284, y: 0.436, width: 0.099),
            Self.observation("15 3:40,0", x: 0.469, y: 0.436, width: 0.136),
            Self.observation("142", x: 0.621, y: 0.437, width: 0.049),
        ]
        let observations = Self.heartRateTable(lastRow: lastRow)
        #expect(MonitorParser.parse(observations).rate.value == 17)

        let rows = MonitorParser.intervalRows(observations).filter { !$0.isSummary }
        #expect(rows.map(\.rate) == [17, 16, nil])
        #expect(rows.map(\.distanceM) == [1076, 1065, 15])
        #expect(rows.last?.splitMs == 220_000)
    }

    @Test func separatesARateAndHeartRateReadAsOneNumber() {
        // HR-0002's last row: "21138" is 21 s/m and 138 bpm.
        #expect(MonitorParser.rateBeforeHeartRate("21138") == "21")
        #expect(MonitorParser.rateBeforeHeartRate("1899") == "18")
        #expect(MonitorParser.rateBeforeHeartRate("21") == nil, "A plain rate is left alone.")
        #expect(MonitorParser.rateBeforeHeartRate("6526") == nil, "Metres never pass as a rate and heart rate.")

        let rows = MonitorParser.intervalRows(Self.heartRateTable(lastRow: [
            Self.observation("25:34.1", x: 0.284, y: 0.436, width: 0.099),
            Self.observation("102 2:47.1", x: 0.469, y: 0.436, width: 0.136),
            Self.observation("21138", x: 0.610, y: 0.437, width: 0.080),
        ]))
        #expect(rows.last?.rate == 21)
    }

    @Test func keepsTheOtherFieldsAndRecoversTheTimeWhenTheColonIsLost() {
        let fields = MonitorParser.parse(Self.table(summary: [
            Self.observation("5217", x: 0.317, y: 0.593),
            Self.observation("1500", x: 0.390, y: 0.594, width: 0.043),
            Self.observation("1:47.2 21", x: 0.466, y: 0.595, width: 0.087),
        ]))

        #expect(fields.distanceM.value == 1500)
        #expect(fields.splitMs.value == 107_200)
        #expect(fields.rate.value == 21)
        // 5217 → 5:21.7, which agrees with 1:47.2 × 3 = 5:21.6 within the monitor's truncation.
        #expect(fields.elapsedTimeMs.value == 321_700)
        #expect(fields.elapsedTimeMs.confidence < 0.5, "A rebuilt time must show as low confidence on Review.")
    }

    @Test func leavesTheTimeEmptyWhenTheDigitsDisagreeWithTheSplit() {
        // macOS Vision's reading of the same photo: the 7 misread as a 3 → 5:21.3, 0.3 s under
        // split × distance, which the monitor's truncated split can't produce.
        let fields = MonitorParser.parse(Self.table(summary: [
            Self.observation("5213", x: 0.317, y: 0.593),
            Self.observation("1500", x: 0.390, y: 0.594, width: 0.043),
            Self.observation("1:47.2 21", x: 0.466, y: 0.595, width: 0.087),
        ]))

        #expect(fields.elapsedTimeMs.value == nil)
        #expect(fields.distanceM.value == 1500)
        #expect(fields.splitMs.value == 107_200)
        #expect(fields.rate.value == 21)
    }

    @Test func separatesASplitAndRateReadWithNoSpaceBetween() {
        let fields = MonitorParser.parse(Self.table(summary: [
            Self.observation("5:21.7", x: 0.317, y: 0.593),
            Self.observation("1500", x: 0.390, y: 0.594, width: 0.043),
            Self.observation("1:47.221", x: 0.466, y: 0.595, width: 0.087),
        ]))

        #expect(fields.elapsedTimeMs.value == 321_700)
        #expect(fields.elapsedTimeMs.confidence == 1, "A cleanly read time keeps Vision's own confidence.")
        #expect(fields.distanceM.value == 1500)
        #expect(fields.splitMs.value == 107_200)
        #expect(fields.rate.value == 21)
    }

    @Test func mergedTokenSplittingNeverCutsARealDuration() {
        #expect(MonitorParser.splitMergedSplitAndRate("1:47.221") == ["1:47.2", "21"])
        #expect(MonitorParser.splitMergedSplitAndRate("1:47.2") == ["1:47.2"])
        #expect(MonitorParser.splitMergedSplitAndRate("34:40.1") == ["34:40.1"])
        #expect(MonitorParser.splitMergedSplitAndRate("1:00:03.7") == ["1:00:03.7"])
        #expect(MonitorParser.splitMergedSplitAndRate(":40.7") == [":40.7"])
    }

    @Test func recoversColonlessTimesOnlyInsideTheSplitWindow() {
        #expect(MonitorParser.recoveredTimeMs(fromDigits: "5217", splitMs: 107_200, distanceM: 1500) == 321_700)
        #expect(MonitorParser.recoveredTimeMs(fromDigits: "5213", splitMs: 107_200, distanceM: 1500) == nil)
        // IMG_0880: 1:00:03.7 over 13,050 m at 2:18.0.
        #expect(MonitorParser.recoveredTimeMs(fromDigits: "100037", splitMs: 138_000, distanceM: 13_050) == 3_603_700)
        // Seconds can't be 60 or more.
        #expect(MonitorParser.recoveredTimeMs(fromDigits: "5617", splitMs: 107_200, distanceM: 1500) == nil)
        // Too few digits to be M:SS.d, or letters mixed in: not a time that lost its colon.
        #expect(MonitorParser.recoveredTimeMs(fromDigits: "521", splitMs: 107_200, distanceM: 1500) == nil)
        #expect(MonitorParser.recoveredTimeMs(fromDigits: "52l7", splitMs: 107_200, distanceM: 1500) == nil)
    }

    // MARK: - Ambiguous interval titles (IMG_0897 / IMG_0898, PM3)

    @Test func readsARepDistanceWhenTheXWasReadAsAZero() {
        // The PM3's 20x500m table: total 10,000 m, per-rep rows of 500 m.
        let observations: [RecognizedTextObservation] = [
            Self.observation("200500m/:20r", x: 0.344, y: 0.625, width: 0.166),
            Self.observation("time meter", x: 0.400, y: 0.576, width: 0.145),
            Self.observation(",500m 5/m", x: 0.559, y: 0.584, width: 0.139),
            Self.observation("34:40.1", x: 0.340, y: 0.548),
            Self.observation("10000", x: 0.443, y: 0.552),
            Self.observation("1:44.0", x: 0.533, y: 0.555),
            Self.observation("29", x: 0.601, y: 0.557, width: 0.031),
            Self.observation("1:46.5", x: 0.351, y: 0.520),
            Self.observation("500", x: 0.455, y: 0.525),
            Self.observation("1:46.5", x: 0.534, y: 0.528),
            Self.observation("29", x: 0.603, y: 0.531, width: 0.031),
        ]
        let fields = MonitorParser.parse(observations)

        #expect(fields.repDistanceM == 500)
        #expect(fields.distanceM.value == 10_000)
    }

    @Test func ambiguousTitleNeedsTheTableToBackIt() {
        // Backed by the total (20 × 500 = 10,000) or by two per-rep rows.
        #expect(MonitorParser.repDistance(fromAmbiguousTitle: "200500m/:20r", totalDistanceM: 10_000, rowNumbers: []) == 500)
        #expect(MonitorParser.repDistance(fromAmbiguousTitle: "200500ml20г", totalDistanceM: nil, rowNumbers: [500, 29, 500, 30]) == 500)
        // 2x1000m with the x read as 0.
        #expect(MonitorParser.repDistance(fromAmbiguousTitle: "201000m/2:00r", totalDistanceM: 2000, rowNumbers: []) == 1000)
        // Nothing in the table agrees: no guess.
        #expect(MonitorParser.repDistance(fromAmbiguousTitle: "200500m/:20r", totalDistanceM: 6000, rowNumbers: [1500, 3000]) == nil)
        // Single pieces never split into a rep count and distance.
        #expect(MonitorParser.repDistance(fromAmbiguousTitle: "10000m", totalDistanceM: 10_000, rowNumbers: [2000, 4000]) == nil)
        #expect(MonitorParser.repDistance(fromAmbiguousTitle: "21097m", totalDistanceM: 21_097, rowNumbers: []) == nil)
    }
}
