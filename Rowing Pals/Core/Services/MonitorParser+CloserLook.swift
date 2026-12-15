//
//  MonitorParser+CloserLook.swift
//  Rowing Pals
//

import CoreGraphics
import Foundation

/// Settling a row whose numbers disagree by reading the table again, closer in.
///
/// The monitor works each split out from the row's time and metres, so a row that doesn't add up
/// holds a misread digit, but the row alone can't say which. iOS 27.2's Vision misreads other digits
/// than iOS 26.5's did (2026-12-15: "1:46.5" as "1:45.5", "1:43.7" as "1:43.3", always sure of
/// itself), and seldom the same digit at another size. So `OCRService` reads the table again at
/// other sizes, and the time and split read most often that add up are kept. Nothing is ever worked
/// out: a number is only replaced by one Vision read in that place.
nonisolated extension MonitorParser {
    /// The part of the photo holding the results table, in Vision's normalized coordinates.
    struct TableArea {
        let region: CGRect
        /// The usual height of a number in it, as a share of the photo's height.
        let textHeight: CGFloat
    }

    /// A table row's time and split, and the sums its monitor could have made with them.
    private struct Sums {
        /// The row's place among `clusterRows`.
        let rowIndex: Int
        let time: Candidate
        let split: Candidate
        /// Metres and the time before this row began: the row's own, less the row above's metres (a
        /// distance piece's running metres), or less its time (a timed piece's running time).
        let ways: [(distanceM: Int, startMs: Int)]

        func addUp(timeMs: Int, splitMs: Int) -> Bool {
            ways.contains { way in
                MonitorRow(timeMs: timeMs - way.startMs, distanceM: way.distanceM, splitMs: splitMs).addsUp
            }
        }

        var addUp: Bool {
            guard let timeMs = parseDurationMs(time.text), let splitMs = parseDurationMs(split.text) else { return false }
            return addUp(timeMs: timeMs, splitMs: splitMs)
        }
    }

    /// Where to look again: the whole table, when any of its rows doesn't add up. Nil when they all
    /// do, or there's no table, so a photo that read well is read once.
    static func tableToReadAgain(_ observations: [RecognizedTextObservation]) -> TableArea? {
        let rows = sums(in: observations)
        guard rows.contains(where: { !$0.addUp }) else { return nil }
        let cells = rows.flatMap { [$0.time.box, $0.split.box] }
        guard let first = cells.first else { return nil }
        let heights = cells.map(\.height).sorted()
        let region = cells.dropFirst().reduce(first) { $0.union($1) }
            .insetBy(dx: -0.03, dy: -0.015)
            .intersection(CGRect(x: 0, y: 0, width: 1, height: 1))
        return TableArea(region: region, textHeight: heights[heights.count / 2])
    }

    /// The rows (by their place in `clusterRows`) whose time, metres and split all read but can't all
    /// be right. A row with a reading missing can't be judged, and isn't here.
    static func rowsThatDontAddUp(_ observations: [RecognizedTextObservation]) -> Set<Int> {
        Set(sums(in: observations).filter { row in
            parseDurationMs(row.time.text) != nil && parseDurationMs(row.split.text) != nil && !row.addUp
        }.map(\.rowIndex))
    }

    /// `observations` with each row that doesn't add up given the time and split read most often
    /// among those that do. A row is left as it was when no reading adds up, or two tie.
    static func settled(_ observations: [RecognizedTextObservation], by looks: [[RecognizedTextObservation]]) -> [RecognizedTextObservation] {
        let durations = looks.map { byShape(candidates(in: $0)).durations }
        var result = observations
        for row in sums(in: observations) where !row.addUp {
            let times = readings(of: row.time, in: durations)
            let splits = readings(of: row.split, in: durations)
            var best: (time: Reading, split: Reading)?
            var isTied = false
            for time in times {
                for split in splits where row.addUp(timeMs: time.ms, splitMs: split.ms) {
                    let count = time.count + split.count
                    let bestCount = best.map { $0.time.count + $0.split.count } ?? 0
                    if count > bestCount {
                        best = (time, split)
                        isTied = false
                    } else if count == bestCount {
                        isTied = true
                    }
                }
            }
            guard let best, !isTied else { continue }
            replace(row.time, with: best.time, in: &result)
            replace(row.split, with: best.split, in: &result)
        }
        return result
    }

    /// Every row under the header with a time, metres and a split, top to bottom, the summary first.
    private static func sums(in observations: [RecognizedTextObservation]) -> [Sums] {
        let rows = clusterRows(observations)
        guard let headerIndex = rows.firstIndex(where: isHeaderRow) else { return [] }
        var result: [Sums] = []
        var isPastSummary = false
        // What read of the row above, even when not all of it did: running totals carry on from it.
        var above: (timeMs: Int?, distanceM: Int?)?
        for (index, row) in rows.enumerated().dropFirst(headerIndex + 1) {
            let all = candidates(in: row)
            let (durations, numbers) = byShape(all)
            // The summary is a total, not the row above the first one. It is the first row with four
            // values (as in `parse`), whether or not they all read.
            let isSummary = !isPastSummary && all.count >= 4
            if isSummary { isPastSummary = true }
            guard durations.count == 2 else { continue }
            let distanceM = numbers.first { $0.x > durations[0].x && $0.x < durations[1].x }.flatMap { parseDistanceM($0.text) }
            defer {
                if isPastSummary, !isSummary { above = (parseDurationMs(durations[0].text), distanceM) }
            }
            guard let distanceM else { continue }
            var ways = [(distanceM: distanceM, startMs: 0)]
            if let metres = above?.distanceM { ways.append((distanceM - metres, 0)) }
            if let timeMs = above?.timeMs { ways.append((distanceM, timeMs)) }
            result.append(Sums(rowIndex: index, time: durations[0], split: durations[1], ways: ways))
        }
        return result
    }

    /// One value read for a time or split, and how many looks read it.
    private struct Reading {
        let ms: Int
        let text: String
        var count: Int
    }

    /// What every look, the first included, read where `cell` is.
    private static func readings(of cell: Candidate, in looks: [[Candidate]]) -> [Reading] {
        let found = looks.compactMap { look in
            look.filter { abs($0.box.midY - cell.box.midY) <= cell.box.height / 2 && abs($0.x - cell.x) <= 0.04 }
                .min { abs($0.x - cell.x) < abs($1.x - cell.x) }
        }
        var readings: [Reading] = []
        for candidate in [cell] + found {
            guard let ms = parseDurationMs(candidate.text) else { continue }
            if let index = readings.firstIndex(where: { $0.ms == ms }) {
                readings[index].count += 1
            } else {
                readings.append(Reading(ms: ms, text: candidate.text, count: 1))
            }
        }
        return readings
    }

    /// Puts a reading in the place of `cell` in the observation it came from, leaving anything read
    /// with it (a rate) as it was.
    private static func replace(_ cell: Candidate, with reading: Reading, in observations: inout [RecognizedTextObservation]) {
        guard parseDurationMs(cell.text) != reading.ms,
              let index = observations.firstIndex(where: { $0.boundingBox == cell.box && $0.text.contains(cell.text) })
        else { return }
        let old = observations[index]
        // A time and a split alike in one observation: the one on the cell's own side.
        let options: String.CompareOptions = cell.x > cell.box.midX ? .backwards : []
        guard let range = old.text.range(of: cell.text, options: options) else { return }
        observations[index] = RecognizedTextObservation(
            text: old.text.replacingCharacters(in: range, with: reading.text),
            boundingBox: old.boundingBox,
            confidence: old.confidence
        )
    }
}
