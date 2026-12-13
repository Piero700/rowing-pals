//
//  ShareCardRules.swift
//  Rowing Pals
//

import Foundation
import PaceEngine

/// What goes on the picture a coach shares to WhatsApp (decision 110): the week's rows, one
/// workout's pieces, the date range and the footer.
nonisolated enum ShareCardRules {
    static let footer = "Attendance can be done at rowingpals.com/go"
    static let link = URL(string: "https://rowingpals.com/go")

    // MARK: - Week

    static func weekRows(practices: [Practice], workouts: [CoachWorkout], water: [WaterSession],
                         events: [ClubEvent], audience: ShareAudience, range: DateInterval,
                         calendar: Calendar) -> [ShareCardRow] {
        var rows: [ShareCardRow] = []

        for practice in practices where !practice.cancelled
            && keeps(practice.squadIds, audience) && inRange(range, practice.startsAt) {
            let detail = [practice.place, boatsText(PracticeFold.sessions(in: practice, from: water))].compactMap { $0 }
            rows.append(row(id: "practice-\(practice.id)", start: practice.startsAt, timed: true,
                            title: practice.displayTitle, detail: detail.isEmpty ? nil : detail.joined(separator: " · "),
                            calendar: calendar))
        }

        for workout in workouts where workout.audience != .rowers && keeps(workout, audience) {
            guard let start = WorkoutRules.startDate(workout, calendar: calendar)
                    ?? WorkoutRules.day(workout.workoutDate, calendar: calendar),
                  inRange(range, start) else { continue }
            let timed = WorkoutRules.startDate(workout, calendar: calendar) != nil
            let summary = WorkoutRules.piecesSummary(workout.pieces) ?? workout.title
            let extras = [WorkoutRules.rateText(workout.pieces), WorkoutRules.restText(workout.pieces).map(restText)]
                .compactMap { $0 }
            rows.append(row(id: "workout-\(workout.id)", start: start, timed: timed,
                            title: "Erg · \(summary)",
                            detail: extras.isEmpty ? nil : extras.joined(separator: " · "), calendar: calendar))
        }

        // Boats planned for an open practice are on its row (decision 123); only the rest get their own.
        for session in PracticeFold.standalone(water, practices: practices)
        where inRange(range, session.startsAt) && keeps(session, practices, events, audience) {
            rows.append(row(id: "water-\(session.id)", start: session.startsAt, timed: true, title: "Water",
                            detail: session.meetAt.map { "meet \($0)" }, calendar: calendar))
        }

        for event in events where keeps(event.squadIds, audience) {
            guard let first = WorkoutRules.day(event.firstDay, calendar: calendar),
                  let last = WorkoutRules.day(event.lastDay, calendar: calendar) else { continue }
            let begin = max(first, calendar.startOfDay(for: range.start))
            guard begin <= last, inRange(range, begin) else { continue }
            rows.append(row(id: "event-\(event.id)", start: begin, timed: false, title: event.name,
                            detail: event.place, calendar: calendar))
        }

        return rows.sorted { $0.start < $1.start }
    }

    /// "24–30 Nov", or across months "28 Nov – 4 Dec". The range's end is exclusive, as a week's is.
    static func dateRangeText(_ range: DateInterval, calendar: Calendar) -> String {
        let first = range.start
        let last = range.end > range.start ? range.end.addingTimeInterval(-1) : range.start
        let a = calendar.dateComponents([.day, .month, .year], from: first)
        let b = calendar.dateComponents([.day, .month, .year], from: last)
        let month = monthShort(last, calendar)
        if a.month == b.month && a.year == b.year {
            if a.day == b.day { return "\(b.day ?? 0) \(month)" }
            return "\(a.day ?? 0)–\(b.day ?? 0) \(month)"
        }
        return "\(a.day ?? 0) \(monthShort(first, calendar)) – \(b.day ?? 0) \(month)"
    }

    // MARK: - Workout

    /// One row per piece.
    static func workoutRows(_ workout: CoachWorkout) -> [ShareCardRow] {
        workout.pieces.enumerated().map { index, piece in
            ShareCardRow(id: "piece-\(index)", start: .distantPast, dayText: "", timeText: nil,
                         title: WorkoutRules.pieceTitle(piece), detail: pieceDetail(piece))
        }
    }

    /// A piece's targets on the card: "rate 26–28 · split 1:42 · 5:00 rest", or nil with none.
    static func pieceDetail(_ piece: WorkoutPiece) -> String? {
        var parts: [String] = []
        if let rate = WorkoutRules.rateText(piece) { parts.append("rate \(rate)") }
        if let split = piece.splitMs { parts.append("split \(WorkoutRules.splitText(split))") }
        if let rest = piece.restMs, rest > 0 { parts.append(restText(WorkoutRules.clock(rest))) }
        return parts.isEmpty ? nil : parts.joined(separator: " · ")
    }

    /// "Novice men · Wed 25 Nov · 06:30 · UT2": who the workout is for, when, then its zone when one
    /// was chosen or it's a test day (AN).
    static func workoutSubheading(_ workout: CoachWorkout, clubName: String, squads: [UUID: String],
                                  calendar: Calendar) -> String {
        var parts = [workoutAudience(workout, clubName: clubName, squads: squads),
                     WorkoutRules.whenText(workout, calendar: calendar)]
        if workout.zone != nil || workout.isTestDay { parts.append(WorkoutRules.zone(of: workout).rawValue) }
        return parts.joined(separator: " · ")
    }

    /// Who the workout card is for: its squads' names, or the club. A workout set for chosen rowers
    /// is named by the club, as no rower's name goes on the picture.
    static func workoutAudience(_ workout: CoachWorkout, clubName: String, squads: [UUID: String]) -> String {
        switch workout.audience {
        case .squads:
            let names = workout.squadIds.compactMap { squads[$0] }.sorted()
            return names.isEmpty ? clubName : names.joined(separator: ", ")
        case .club, .rowers:
            return clubName
        }
    }

    // MARK: - Private

    /// "5:00 rest".
    private static func restText(_ clock: String) -> String { "\(clock) rest" }

    private static func row(id: String, start: Date, timed: Bool, title: String, detail: String?,
                            calendar: Calendar) -> ShareCardRow {
        ShareCardRow(id: id, start: start,
                     dayText: CalendarRules.weekdayShort(start, calendar: calendar).capitalized,
                     timeText: timed ? CalendarRules.time(start, calendar: calendar) : nil,
                     title: title, detail: detail)
    }

    /// The range's end is exclusive, as a week's is.
    private static func inRange(_ range: DateInterval, _ date: Date) -> Bool {
        date >= range.start && date < range.end
    }

    private static func monthShort(_ date: Date, _ calendar: Calendar) -> String {
        DateFormatterCache.formatter("MMM", calendar: calendar, timeZone: calendar.timeZone, locale: "en_GB")
            .string(from: date)
    }

    private static func keeps(_ squadIds: [UUID], _ audience: ShareAudience) -> Bool {
        switch audience {
        case .club: true
        case .squad(let squad): squadIds.isEmpty || squadIds.contains(squad)
        }
    }

    private static func keeps(_ workout: CoachWorkout, _ audience: ShareAudience) -> Bool {
        switch audience {
        case .club: true
        case .squad(let squad): workout.audience == .club || workout.squadIds.contains(squad)
        }
    }

    /// "Boats planned", with " · meet 06:15" from the first session that has a meet time; nil with none.
    private static func boatsText(_ sessions: [WaterSession]) -> String? {
        guard !sessions.isEmpty else { return nil }
        guard let meet = sessions.lazy.compactMap(\.meetAt).first else { return "Boats planned" }
        return "Boats planned · meet \(meet)"
    }

    private static func keeps(_ session: WaterSession, _ practices: [Practice], _ events: [ClubEvent],
                              _ audience: ShareAudience) -> Bool {
        if let id = session.practiceId, let practice = practices.first(where: { $0.id == id }) {
            return keeps(practice.squadIds, audience)
        }
        if let id = session.eventId, let event = events.first(where: { $0.id == id }) {
            return keeps(event.squadIds, audience)
        }
        return true
    }
}
