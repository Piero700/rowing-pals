//
//  ScreenOrder.swift
//  Rowing Pals
//

import Foundation

/// Puts the photos of one workout's monitor screens in order, whatever order they were added in
/// (user, 2026-12-11: "it should be able to tell which order is right without having to do it
/// yourself"). Pure, so it can be tested without photos.
///
/// What the screens show decides, strongest first:
/// 1. Rows that all carry their number go by number.
/// 2. A continuous piece's rows run up (the metres on a distance piece, the elapsed time on a timed
///    one), so each screen goes by where its rows start.
/// 3. Otherwise the order in which the most rows overlap from one screen to the next wins (the last
///    screen of a list usually repeats a few rows of the one before).
/// 4. Then the time each photo was taken, earliest first.
/// 5. Then the order they were added.
nonisolated enum ScreenOrder {
    struct Screen: Equatable {
        /// The interval or split rows read off the screen, without the summary row.
        var rows: [MonitorRow]
        /// When the photo was taken, from its own data; nil for a camera photo or one without it.
        var takenAt: Date?
    }

    /// Above this many screens every ordering isn't tried: they go by time taken, then as added.
    static let maxScreensToSearch = 6

    /// The screens' indices in workout order.
    static func order(_ screens: [Screen], isInterval: Bool) -> [Int] {
        let indices = Array(screens.indices)
        guard screens.count > 1 else { return indices }
        if let byNumber = orderByNumber(screens) { return byNumber }
        if !isInterval, let byRunningValue = orderByRunningValue(screens) { return byRunningValue }
        guard screens.count <= maxScreensToSearch else { return orderByTimeTaken(screens) }
        return bestPermutation(screens)
    }

    // MARK: - 1. Numbers

    private static func orderByNumber(_ screens: [Screen]) -> [Int]? {
        let firsts = screens.map { screen -> Int? in
            guard !screen.rows.isEmpty, screen.rows.allSatisfy({ $0.number != nil }) else { return nil }
            return screen.rows.compactMap(\.number).min()
        }
        guard firsts.allSatisfy({ $0 != nil }) else { return nil }
        return screens.indices.sorted { (firsts[$0] ?? 0, $0) < (firsts[$1] ?? 0, $1) }
    }

    // MARK: - 2. Running metres or time

    private enum Running: Equatable { case metres, time }

    /// Where a screen's rows start, when they run up on every row (at least two of them).
    private static func runningStart(_ rows: [MonitorRow]) -> (Running, Int)? {
        guard rows.count >= 2 else { return nil }
        let metres = rows.compactMap(\.distanceM)
        if metres.count == rows.count, zip(metres, metres.dropFirst()).allSatisfy({ $0 < $1 }), let first = metres.first {
            return (.metres, first)
        }
        let times = rows.compactMap(\.timeMs)
        if times.count == rows.count, zip(times, times.dropFirst()).allSatisfy({ $0 < $1 }), let first = times.first {
            return (.time, first)
        }
        return nil
    }

    private static func orderByRunningValue(_ screens: [Screen]) -> [Int]? {
        let starts = screens.map { runningStart($0.rows) }
        guard let kind = starts.first??.0, starts.allSatisfy({ $0?.0 == kind }) else { return nil }
        return screens.indices.sorted { (starts[$0]?.1 ?? 0, $0) < (starts[$1]?.1 ?? 0, $1) }
    }

    // MARK: - 3–5. Overlap, then time taken, then as added

    private static func orderByTimeTaken(_ screens: [Screen]) -> [Int] {
        screens.indices.sorted { a, b in
            switch (screens[a].takenAt, screens[b].takenAt) {
            case let (first?, second?) where first != second: first < second
            default: a < b
            }
        }
    }

    /// Every ordering scored: each overlapping row between neighbours counts far more than any number
    /// of photos in the order they were taken, which counts more than any number added in order.
    private static func bestPermutation(_ screens: [Screen]) -> [Int] {
        let n = screens.count
        var overlap = Array(repeating: Array(repeating: 0, count: n), count: n)
        for a in 0..<n {
            for b in 0..<n where a != b {
                overlap[a][b] = NotepadRules.overlapLength(screens[a].rows, screens[b].rows)
            }
        }
        let pairs = n * (n - 1) / 2
        let timeWeight = pairs + 1
        let overlapWeight = timeWeight * (pairs + 1)

        func score(_ order: [Int]) -> Int {
            var total = 0
            for (a, b) in zip(order, order.dropFirst()) { total += overlap[a][b] * overlapWeight }
            for i in 0..<n {
                for j in (i + 1)..<n {
                    let (a, b) = (order[i], order[j])
                    if let first = screens[a].takenAt, let second = screens[b].takenAt, first < second {
                        total += timeWeight
                    }
                    if a < b { total += 1 }
                }
            }
            return total
        }

        var best = Array(0..<n)
        var bestScore = score(best)
        for order in permutations(Array(0..<n)) {
            let value = score(order)
            if value > bestScore {
                best = order
                bestScore = value
            }
        }
        return best
    }

    private static func permutations(_ items: [Int]) -> [[Int]] {
        guard items.count > 1 else { return [items] }
        return items.indices.flatMap { index -> [[Int]] in
            var rest = items
            let item = rest.remove(at: index)
            return permutations(rest).map { [item] + $0 }
        }
    }
}
