//
//  DayChipRules.swift
//  Rowing Pals
//

import Foundation

/// What a day of the wide Calendar's month shows and how much of it fits (decision 118).
enum DayChipRules {
    /// The chips that fit in `max` lines. When they overflow, the last line is a "+N" count, so
    /// `max - 1` chips show and `more` says how many are left out.
    static func visible(_ chips: [DayChip], fitting max: Int) -> (shown: [DayChip], more: Int) {
        let room = Swift.max(max, 0)
        guard chips.count > room else { return (chips, 0) }
        let shown = Array(chips.prefix(Swift.max(room - 1, 0)))
        return (shown, chips.count - shown.count)
    }

    /// Lines a chip needs: one, or two when its name is longer than a line holds. A chip never
    /// takes more than two, so a very long name still ends in an ellipsis on the second line.
    static func lines(for chip: DayChip, charsPerLine: Int) -> Int {
        chip.text.count > charsPerLine ? 2 : 1
    }

    /// The chips that fit in `lines` lines of a cell, each taking one or two. When they overflow,
    /// the last line is kept for a "+N" count.
    static func visible(_ chips: [DayChip], lines budget: Int, charsPerLine: Int) -> (shown: [DayChip], more: Int) {
        let costs = chips.map { lines(for: $0, charsPerLine: charsPerLine) }
        if costs.reduce(0, +) <= max(budget, 0) { return (chips, 0) }
        var used = 0
        var shown: [DayChip] = []
        for (chip, cost) in zip(chips, costs) {
            guard used + cost <= budget - 1 else { break }
            used += cost
            shown.append(chip)
        }
        return (shown, chips.count - shown.count)
    }

    /// A day's chips: events first, then everything else by start time. A land session with no
    /// set time comes after the timed ones. Cancelled practices have none, as they have no dot.
    static func chips(
        practices: [Practice],
        workouts: [CoachWorkout],
        waterSessions: [WaterSession],
        events: [ClubEvent],
        calendar: Calendar
    ) -> [DayChip] {
        var timed: [(start: Date?, chip: DayChip)] = []
        for practice in practices where !practice.cancelled {
            let time = CalendarRules.time(practice.startsAt, calendar: calendar)
            timed.append((practice.startsAt, DayChip(kind: .practice, text: "\(practice.displayTitle) \(time)")))
        }
        for workout in workouts {
            timed.append((WorkoutRules.startDate(workout, calendar: calendar), DayChip(kind: .workout, text: workout.title)))
        }
        for session in waterSessions {
            let time = CalendarRules.time(session.startsAt, calendar: calendar)
            timed.append((session.startsAt, DayChip(kind: .water, text: "Water \(time)")))
        }
        let ordered = timed.enumerated().sorted { a, b in
            switch (a.element.start, b.element.start) {
            case let (x?, y?) where x != y: return x < y
            case (_?, nil): return true
            case (nil, _?): return false
            default: return a.offset < b.offset
            }
        }
        return events.map { DayChip(kind: .event, text: $0.name) } + ordered.map(\.element.chip)
    }
}
