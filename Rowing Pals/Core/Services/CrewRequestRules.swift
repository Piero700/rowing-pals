//
//  CrewRequestRules.swift
//  Rowing Pals
//

import Foundation

/// The words and counts for asking for a crew (decision 131).
enum CrewRequestRules {
    /// "an 8", "a coxed 4": as the alert (send-push `boatPhrase`) and the web say it.
    static func boat(_ type: BoatType) -> String {
        switch type {
        case .single: "a single"
        case .double: "a double"
        case .pair: "a pair"
        case .four: "a coxless 4"
        case .coxedFour: "a coxed 4"
        case .quad: "a quad"
        case .coxedQuad: "a coxed quad"
        case .eight: "an 8"
        }
    }

    /// "today", "tomorrow" or "on Sat 19 Dec".
    static func day(_ date: Date, now: Date, calendar: Calendar) -> String {
        if calendar.isDate(date, inSameDayAs: now) { return "today" }
        if let tomorrow = calendar.date(byAdding: .day, value: 1, to: now), calendar.isDate(date, inSameDayAs: tomorrow) {
            return "tomorrow"
        }
        return "on \(CalendarRules.dayLabel(date, calendar: calendar))"
    }

    /// The alert the rowers get.
    static func question(_ type: BoatType, startsAt: Date, now: Date, calendar: Calendar) -> String {
        "We want to send out \(boat(type)) \(day(startsAt, now: now, calendar: calendar)) at \(CalendarRules.time(startsAt, calendar: calendar)). Are you available?"
    }

    /// What one person said, for the list and its ticks.
    static func answer(of userId: UUID, in responses: [PracticeResponse]) -> PracticeAnswer? {
        responses.first { $0.userId == userId }?.answer
    }

    /// "3 of 9 available · 4 no answer".
    static func summary(_ request: CrewRequest, responses: [PracticeResponse]) -> String {
        let answers = request.rowerIds.map { answer(of: $0, in: responses) }
        let available = answers.filter { $0 == .going }.count
        let waiting = answers.filter { $0 == nil }.count
        let start = "\(available) of \(answers.count) available"
        return waiting == 0 ? start : "\(start) · \(waiting) no answer"
    }

    /// Ticked to start with: everyone the session is for who hasn't answered.
    static func startingPicks(members: [ClubMember], responses: [PracticeResponse]) -> Set<UUID> {
        Set(members.map(\.id).filter { answer(of: $0, in: responses) == nil })
    }
}
