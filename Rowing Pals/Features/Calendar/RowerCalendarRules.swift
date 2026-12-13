//
//  RowerCalendarRules.swift
//  Rowing Pals
//

import Foundation

/// How the rower's month with the week opened reads (decision 115): a session's icon, its mark,
/// how many chips a day shows and in what order; and what the wide Calendar's detail pane shows
/// before the rower picks something (decision 118).
nonisolated enum RowerCalendarRules {
    /// The most chips a day of the open week shows before "+1".
    static let maxChips = 3

    /// A dumbbell for weights and mixed sessions, a wave for water, a stopwatch for the rest.
    static func icon(for practice: Practice) -> RPIcon {
        if practice.kind.hasPlan { return .dumbbell }
        if practice.title?.localizedCaseInsensitiveContains("water") == true { return .water }
        return .stopwatch
    }

    /// The register's mark wins once it's taken; before that the rower's answer; a past session with
    /// neither shows no mark (it can't be answered any more).
    static func mark(answer: PracticeAnswer?, attendance: RegisterMark?, isPast: Bool) -> RowerDayChipModel.Mark {
        if let attendance {
            if attendance.attended { return .attended }
            return attendance.counted ? .missed : .none
        }
        switch answer {
        case .going: return .available
        case .cant: return .cant
        case nil: return isPast ? .none : .open
        }
    }

    /// The chips a day shows, and how many more there are ("+1").
    static func visible(_ chips: [RowerDayChipModel], max: Int = maxChips) -> (shown: [RowerDayChipModel], overflow: Int) {
        (Array(chips.prefix(max)), Swift.max(0, chips.count - max))
    }

    /// Races first (they last all day), then the sessions by start time.
    static func orderedChips(races: [RowerDayChipModel], timed: [(Date, RowerDayChipModel)]) -> [RowerDayChipModel] {
        races + timed.sorted { $0.0 < $1.0 }.map(\.1)
    }

    /// The next practice that has not finished (so one under way still counts), else the next race
    /// or event that has not finished, else the next water session of its own; nil when nothing is coming up.
    static func defaultDetail(practices: [Practice], water: [WaterSession], events: [ClubEvent],
                              now: Date, calendar: Calendar) -> AppRoute? {
        if let practice = practices.filter({ !$0.cancelled && $0.endsAt > now }).min(by: { $0.startsAt < $1.startsAt }) {
            return .practice(practice.id)
        }
        let today = WorkoutRules.dayText(now, calendar: calendar)
        if let event = events.filter({ $0.lastDay >= today }).min(by: { ($0.firstDay, $0.lastDay) < ($1.firstDay, $1.lastDay) }) {
            return .event(event.id)
        }
        // A session planned for an open practice opens with that practice, never on its own (decision 123).
        let standalone = PracticeFold.standalone(water, practices: practices)
        if let session = standalone.filter({ $0.endsAt > now }).min(by: { $0.startsAt < $1.startsAt }) {
            return .rowerWaterSession(session.id)
        }
        return nil
    }
}
