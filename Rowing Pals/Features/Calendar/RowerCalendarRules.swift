//
//  RowerCalendarRules.swift
//  Rowing Pals
//

import Foundation

/// What the wide rower Calendar's detail pane shows before the rower picks something (decision 118).
enum RowerCalendarRules {
    /// The next practice that has not finished (so one under way still counts), else the next race
    /// or event that has not finished, else the next water session; nil when nothing is coming up.
    static func defaultDetail(practices: [Practice], water: [WaterSession], events: [ClubEvent],
                              now: Date, calendar: Calendar) -> AppRoute? {
        if let practice = practices.filter({ !$0.cancelled && $0.endsAt > now }).min(by: { $0.startsAt < $1.startsAt }) {
            return .practice(practice.id)
        }
        let today = WorkoutRules.dayText(now, calendar: calendar)
        if let event = events.filter({ $0.lastDay >= today }).min(by: { ($0.firstDay, $0.lastDay) < ($1.firstDay, $1.lastDay) }) {
            return .event(event.id)
        }
        if let session = water.filter({ $0.endsAt > now }).min(by: { $0.startsAt < $1.startsAt }) {
            return .rowerWaterSession(session.id)
        }
        return nil
    }
}
