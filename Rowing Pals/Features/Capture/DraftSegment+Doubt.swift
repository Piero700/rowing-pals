//
//  DraftSegment+Doubt.swift
//  Rowing Pals
//

import Foundation

/// The numbers Review points out because the monitor row they were read from doesn't add up, even
/// after the closer look (user, 2026-12-15): its time, metres and split can't all be right, so one
/// was misread. Each mark goes once the rower changes the number.
extension DraftSegment {
    /// The total row doesn't add up, and its time and metres are still as read.
    var totalDoesntAddUp: Bool {
        totalReadDoesntAddUp && distanceM == readDistanceM && timeMs == readTimeMs
    }

    /// The reps, by their place in `reps`, whose row doesn't add up and still have the time and
    /// metres read.
    var doubtfulReps: Set<Int> {
        let read = readRepRows
        return Set(zip(reps, read).enumerated().compactMap { index, pair in
            let (rep, row) = pair
            return row.doesntAddUp && rep.timeMs == row.timeMs && rep.distanceM == row.distanceM ? index : nil
        })
    }

    static let totalCaption = "The monitor's time, metres and split don't add up. Check the time and metres against your photo."

    var repsCaption: String? {
        let numbers = doubtfulReps.sorted().map { String($0 + 1) }
        guard !numbers.isEmpty else { return nil }
        return numbers.count == 1
            ? "Rep \(numbers[0]) doesn't add up. Check its time and metres against your photo."
            : "Reps \(Self.list(numbers)) don't add up. Check their times and metres against your photos."
    }

    /// A continuous piece's splits aren't on Review to correct, so they are only named.
    var splitsCaption: String? {
        let numbers = splitRows.enumerated().filter(\.element.doesntAddUp).map { String($0.offset + 1) }
        guard !numbers.isEmpty else { return nil }
        return numbers.count == 1
            ? "Split \(numbers[0]) on the monitor doesn't add up, so it may be misread."
            : "Splits \(Self.list(numbers)) on the monitor don't add up, so they may be misread."
    }

    /// "1, 2 and 4".
    private static func list(_ numbers: [String]) -> String {
        guard let last = numbers.last, numbers.count > 1 else { return numbers.first ?? "" }
        return numbers.dropLast().joined(separator: ", ") + " and " + last
    }
}
