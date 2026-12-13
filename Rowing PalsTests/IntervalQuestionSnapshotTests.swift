//
//  IntervalQuestionSnapshotTests.swift
//  Rowing PalsTests
//

import SwiftUI
import Testing
@testable import Rowing_Pals

/// Renders Review's intervals question (read as intervals, read as one piece, then answered) to a
/// PNG so it can be looked at without photographing a monitor. Writes $TMPDIR/interval-question.png.
@MainActor
struct IntervalQuestionSnapshotTests {
    private static func segment(interval: Bool, answered: Bool) -> DraftSegment {
        let rows = (1...10).map { MonitorRow(timeMs: 100_000 + $0 * 100, distanceM: 500, splitMs: 100_000, rate: 24) }
        var fields = ParsedMonitorFields(
            elapsedTimeMs: MonitorField(value: (1...10).reduce(0) { $0 + 100_000 + $1 * 100 }, confidence: 1),
            distanceM: MonitorField(value: 5000, confidence: 1),
            splitMs: MonitorField(value: 100_500, confidence: 1),
            rate: MonitorField(value: 24, confidence: 1),
            repDistanceM: interval ? 500 : nil,
            isIntervalWorkout: interval)
        if interval { fields.repRows = rows } else { fields.splitRows = rows }
        var segment = DraftSegment(label: .main, photoJPEG: Data([1]), fields: fields)
        if answered { segment.setInterval(true) }
        return segment
    }

    @Test func questionRenders() throws {
        let view = VStack(alignment: .leading, spacing: 24) {
            ReviewIntervalQuestion(segment: .constant(Self.segment(interval: true, answered: false)))
            ReviewIntervalQuestion(segment: .constant(Self.segment(interval: false, answered: false)))
            ReviewIntervalQuestion(segment: .constant(Self.segment(interval: true, answered: true)))
        }
        .padding(16)
        .frame(width: 370)
        .background(Tokens.Surface.card)
        .environment(\.colorScheme, .dark)

        let renderer = ImageRenderer(content: view)
        renderer.scale = 2
        let image = try #require(renderer.uiImage)
        let data = try #require(image.pngData())
        let url = FileManager.default.temporaryDirectory.appendingPathComponent("interval-question.png")
        try data.write(to: url)
        print("Interval question snapshot: \(url.path)")
        #expect(image.size.width > 0)
    }
}
