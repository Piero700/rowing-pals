//
//  CoachCalendarViewModel.swift
//  Rowing Pals
//

import Foundation

/// The coach's **Calendar** tab (CoachCalendar; decisions 39, 68, 69): a month in the club's
/// weeks with each day's practices and races marked, the chosen day's practices (with who's
/// available), land sessions and events, next week's availability, and the races coming up.
@MainActor
@Observable
final class CoachCalendarViewModel: MonthWithWeekOpen {
    private(set) var weekStart: WeekStart = .monday
    /// The first day of the month shown.
    var month = Calendar.current.dateInterval(of: .month, for: Date())?.start ?? Date()
    var selectedDay = Calendar.current.startOfDay(for: Date())

    private(set) var practices: [Practice] = []
    private(set) var workouts: [CoachWorkout] = []
    private(set) var events: [ClubEvent] = []
    /// Water sessions this month and their boats (decision 67).
    private(set) var waterSessions: [WaterSession] = []
    private(set) var waterBoats: [UUID: [SessionBoat]] = [:]
    /// Announcements on rowers' Feeds, and those that came off in the last two weeks (decision 75).
    private(set) var announcements: [Announcement] = []
    private(set) var authorNames: [UUID: String] = [:]
    private(set) var squads: [Squad] = []
    private(set) var practiceAudiences: [UUID: Set<UUID>] = [:]
    private(set) var responses: [UUID: [PracticeResponse]] = [:]
    private(set) var eventAudiences: [UUID: Set<UUID>] = [:]
    private(set) var eventResponses: [UUID: [EventResponse]] = [:]
    /// Next week's practices, for the availability card.
    private(set) var nextWeekPractices: [Practice] = []
    private(set) var hasLoaded = false
    var errorMessage: String?

    var calendar: Calendar { weekStart.calendar() }

#if DEBUG
    /// Set by `seed`: `load` then leaves what was seeded alone.
    private var isSeeded = false

    /// For tests: shows these, and does not ask the server. Each practice and event is for
    /// `audiences`, and `responses` holds who answered.
    func seed(practices: [Practice], events: [ClubEvent] = [], workouts: [CoachWorkout] = [],
              waterSessions: [WaterSession] = [], audiences: [UUID: Set<UUID>] = [:], responses: [PracticeResponse] = []) {
        isSeeded = true
        self.practices = practices
        self.workouts = workouts
        self.events = events
        self.waterSessions = waterSessions
        practiceAudiences = audiences
        self.responses = Dictionary(grouping: responses, by: \.practiceId)
        hasLoaded = true
    }
#endif
    var grid: [Date?] { CalendarRules.monthGrid(containing: month, calendar: calendar) }
    var today: Date { calendar.startOfDay(for: Date()) }

    // MARK: - The phone's month with the week opened (as the rower's, 2026-12-13)

    var weeks: [[Date]] { CalendarRules.monthWeeks(containing: month, calendar: calendar) }

    /// The week holding the chosen day is the open one.
    var openWeekStart: Date { CalendarRules.weekStart(of: selectedDay, calendar: calendar) }

    var isAwayFromToday: Bool {
        openWeekStart != CalendarRules.weekStart(of: today, calendar: calendar)
    }

    func isInMonth(_ day: Date) -> Bool {
        calendar.isDate(day, equalTo: month, toGranularity: .month)
    }

    func select(_ day: Date) {
        let day = calendar.startOfDay(for: day)
        let movesMonth = !isInMonth(day)
        if movesMonth { month = calendar.dateInterval(of: .month, for: day)?.start ?? day }
        selectedDay = day
        if movesMonth { Task { await load() } }
    }

    func showMonth(by months: Int) {
        guard let moved = calendar.date(byAdding: .month, value: months, to: month) else { return }
        month = calendar.dateInterval(of: .month, for: moved)?.start ?? moved
        selectedDay = isInMonth(today) ? today : month
        Task { await load() }
    }

    func goToToday() {
        select(today)
    }

    /// The day's chips: races and events first (with how many can race, when it asks), then the
    /// practices by start time with how many said Available, land sessions set on their own and
    /// water sessions. Cancelled practices aren't shown, as the dots never showed them.
    func chips(on day: Date) -> [RowerDayChipModel] {
        let races = events(on: day).map { event in
            RowerDayChipModel(time: nil, kind: event.kind == .race ? .race : .session(.calendar),
                              mark: event.asksAvailability ? .availableCount(counts(for: event).available) : .none)
        }
        let open = practices(on: day).filter { !$0.cancelled }
        var timed: [(Date, RowerDayChipModel)] = open.map { practice in
            (practice.startsAt, RowerDayChipModel(time: CalendarRules.time(practice.startsAt, calendar: calendar),
                                                  kind: .session(RowerCalendarRules.icon(for: practice)),
                                                  mark: .availableCount(counts(for: practice).available)))
        }
        timed += otherWorkouts(on: day).map { workout in
            let start = WorkoutRules.startDate(workout, calendar: calendar)
            return (start ?? day, RowerDayChipModel(time: start.map { CalendarRules.time($0, calendar: calendar) },
                                                    kind: .session(.stopwatch), mark: .none))
        }
        timed += waterSessions(on: day).map { session in
            (session.startsAt, RowerDayChipModel(time: CalendarRules.time(session.startsAt, calendar: calendar),
                                                 kind: .session(.water), mark: .none))
        }
        return RowerCalendarRules.orderedChips(races: races, timed: timed)
    }

    func count(on day: Date) -> Int { chips(on: day).count }

    /// The chosen day, and the next one when the chosen day is today (as the canvas shows).
    var shownDays: [Date] {
        let day = calendar.startOfDay(for: selectedDay)
        guard calendar.isDate(day, inSameDayAs: today), let tomorrow = calendar.date(byAdding: .day, value: 1, to: day) else {
            return [day]
        }
        return [day, tomorrow]
    }

    func heading(for day: Date) -> String {
        let label = CalendarRules.dayLabel(day, calendar: calendar)
        if calendar.isDate(day, inSameDayAs: today) { return "Today · \(label)" }
        if let tomorrow = calendar.date(byAdding: .day, value: 1, to: today), calendar.isDate(day, inSameDayAs: tomorrow) {
            return "Tomorrow · \(label)"
        }
        return label
    }

    func practices(on day: Date) -> [Practice] {
        practices.filter { calendar.isDate($0.startsAt, inSameDayAs: day) }
    }

    func workouts(on day: Date) -> [CoachWorkout] {
        let text = WorkoutRules.dayText(day, calendar: calendar)
        return workouts.filter { $0.workoutDate == text }
    }

    /// The day's water sessions that stand on their own: those planned for an open practice are
    /// drawn inside it (decision 123).
    func waterSessions(on day: Date) -> [WaterSession] {
        PracticeFold.standalone(waterSessions, practices: practices).filter { calendar.isDate($0.startsAt, inSameDayAs: day) }
    }

    /// The boats planned for `practice`, shown inside its card.
    func water(in practice: Practice) -> [WaterSession] {
        PracticeFold.sessions(in: practice, from: waterSessions)
    }

    /// Land sessions set inside `practice`'s time, shown inside its card.
    func workouts(in practice: Practice) -> [CoachWorkout] {
        guard !practice.cancelled else { return [] }
        return PracticeFold.workoutsInside(practice, from: workouts, calendar: calendar)
    }

    /// Whether `practice`'s card holds boats or land sessions.
    func hasInside(_ practice: Practice) -> Bool {
        !water(in: practice).isEmpty || !workouts(in: practice).isEmpty
    }

    /// The day's land sessions that aren't inside one of its open practices.
    func otherWorkouts(on day: Date) -> [CoachWorkout] {
        let inside = Set(practices(on: day).flatMap { workouts(in: $0) }.map(\.id))
        return workouts(on: day).filter { !inside.contains($0.id) }
    }

    /// "4 boats crewed · 12 rowers · sent", "· 1 of 4 sent", "· not sent", or "No boats yet".
    func boatsLine(for session: WaterSession) -> String {
        let boats = waterBoats[session.id] ?? []
        guard !boats.isEmpty else { return "No boats yet" }
        let rowers = Set(boats.flatMap { $0.seats.map(\.userId) }).count
        let sent = boats.filter(\.isSent).count
        let state = sent == boats.count ? "sent" : (sent == 0 ? "not sent" : "\(sent) of \(boats.count) sent")
        return "\(boats.count) boat\(boats.count == 1 ? "" : "s") crewed · \(rowers) rower\(rowers == 1 ? "" : "s") · \(state)"
    }

    /// How many are on rowers' Feeds now.
    var liveAnnouncementCount: Int { announcements.filter { AnnouncementRules.isLive($0, now: Date()) }.count }

    /// "Sarah Lin · posted Fri 16 Oct · until Fri 23 Oct", or "… · ended Sat 10 Oct".
    func announcementLine(_ announcement: Announcement) -> String {
        var parts: [String] = []
        if let author = announcement.createdBy, let name = authorNames[author] { parts.append(name) }
        if AnnouncementRules.isLive(announcement, now: Date()) {
            parts.append("posted \(CalendarRules.dayLabel(announcement.createdAt, calendar: calendar))")
            parts.append("until \(AnnouncementRules.momentText(announcement.expiresAt, calendar: calendar))")
        } else {
            parts.append("ended \(CalendarRules.dayLabel(announcement.expiresAt, calendar: calendar))")
        }
        return parts.joined(separator: " · ")
    }

    func events(on day: Date) -> [ClubEvent] {
        let text = WorkoutRules.dayText(day, calendar: calendar)
        return events.filter { CalendarRules.event($0, covers: text) }
    }

    /// Practices drawn as dots under a day in the month (up to two).
    func dotCount(on day: Date) -> Int {
        min(practices(on: day).filter { !$0.cancelled }.count + waterSessions(on: day).count, 2)
    }

    func counts(for practice: Practice) -> CalendarRules.Counts {
        CalendarRules.counts(audience: practiceAudiences[practice.id] ?? [], responses: responses[practice.id] ?? [])
    }

    /// "Can race · can't · no answer" for an event.
    func counts(for event: ClubEvent) -> CalendarRules.Counts {
        let audience = eventAudiences[event.id] ?? []
        let answers = Dictionary((eventResponses[event.id] ?? []).map { ($0.userId, $0.canCome) }, uniquingKeysWith: { first, _ in first })
        var counts = CalendarRules.Counts()
        for user in audience {
            switch answers[user] {
            case true?: counts.available += 1
            case false?: counts.cant += 1
            case nil: counts.noAnswer += 1
            }
        }
        return counts
    }

    func squadText(for practice: Practice) -> String {
        guard !practice.squadIds.isEmpty else { return "Whole club" }
        let names = squads.filter { practice.squadIds.contains($0.id) }.map(\.name)
        return names.isEmpty ? "Squads" : names.joined(separator: ", ")
    }

    /// Races and events from today on (the "coming up" list).
    var upcomingEvents: [ClubEvent] {
        let text = WorkoutRules.dayText(today, calendar: calendar)
        return events.filter { $0.lastDay >= text }.prefix(3).map { $0 }
    }

    /// "21 of 27 rowers have answered. Tue 06:30 Water: 11 available." — or nil with nothing next week.
    var nextWeekSummary: String? {
        let open = nextWeekPractices.filter { !$0.cancelled }
        guard !open.isEmpty else { return nil }
        let everyone = open.reduce(into: Set<UUID>()) { $0.formUnion(practiceAudiences[$1.id] ?? []) }
        let answered = open.reduce(into: Set<UUID>()) { set, practice in
            set.formUnion((responses[practice.id] ?? []).filter { $0.answer != nil }.map(\.userId))
        }
        var text = "\(answered.count) of \(everyone.count) rower\(everyone.count == 1 ? "" : "s") have answered."
        if let lowest = open.min(by: { counts(for: $0).available < counts(for: $1).available }) {
            let when = "\(CalendarRules.weekdayShort(lowest.startsAt, calendar: calendar).capitalized) \(CalendarRules.time(lowest.startsAt, calendar: calendar))"
            text += " \(when) \(lowest.displayTitle): \(counts(for: lowest).available) available."
        }
        return text
    }

    func moveMonth(by months: Int) {
        month = calendar.date(byAdding: .month, value: months, to: month) ?? month
        Task { await load() }
    }

    func load() async {
#if DEBUG
        guard !isSeeded else { return }
#endif
        weekStart = await CalendarService.weekStart()
        let calendar = calendar
        // Every day the month shows, the faint days of the months either side included.
        let days = weeks.flatMap { $0 }
        guard let first = days.first, let last = days.last else { return }
        let end = calendar.date(byAdding: .day, value: 1, to: last) ?? last
        let nextWeekStart = calendar.date(byAdding: .day, value: 7, to: CalendarRules.weekStart(of: Date(), calendar: calendar)) ?? first
        let nextWeekEnd = calendar.date(byAdding: .day, value: 7, to: nextWeekStart) ?? nextWeekStart
        do {
            let viewer = try await ViewerContext.shared.current()
            // Round 1, all at once: the month's and next week's practices, workouts, events,
            // squads, announcements, members and water sessions.
            let twoWeeksAgo = Date().addingTimeInterval(-14 * 24 * 60 * 60)
            async let monthPractices = CalendarService.clubPractices(from: first, to: end)
            async let weekPractices = CalendarService.clubPractices(from: nextWeekStart, to: nextWeekEnd)
            async let clubWorkouts = WorkoutService.clubWorkouts()
            async let clubEvents = CalendarService.clubEvents(fromDay: WorkoutRules.dayText(min(first, Date()), calendar: calendar))
            async let squadRows = Self.squads(ofClub: viewer.clubId)
            // Announcements are extra too: before their migration the calendar still shows.
            async let announcementRows = (try? await AnnouncementService.club(since: twoWeeksAgo)) ?? []
            async let memberRows = try? await CalendarService.members()
            // Water sessions are extra: before the boats migration the calendar still shows.
            async let waterRows = (try? await BoatService.sessions(from: first, to: end)) ?? []
            let (monthRows, weekRows, workoutRows, eventRows) = try await (monthPractices, weekPractices, clubWorkouts, clubEvents)
            if let loadedSquads = try await squadRows { squads = loadedSquads }
            practices = monthRows
            nextWeekPractices = weekRows
            let firstText = WorkoutRules.dayText(first, calendar: calendar)
            let lastText = WorkoutRules.dayText(last, calendar: calendar)
            workouts = workoutRows.filter { $0.workoutDate >= firstText && $0.workoutDate <= lastText }
            events = eventRows
            announcements = await announcementRows
            if let members = await memberRows {
                authorNames = Dictionary(members.map { ($0.id, $0.displayName) }, uniquingKeysWith: { first, _ in first })
            }
            let water = await waterRows
            waterSessions = water

            // Round 2, all at once: names of authors who aren't members, the water sessions'
            // boats, and who each practice and event is for and who answered.
            let unknownAuthors = Set(announcements.compactMap(\.createdBy).filter { authorNames[$0] == nil })
            async let foundNames = try? await CalendarService.displayNames(of: unknownAuthors)
            async let boatRows = (try? await BoatService.boats(ofSessions: water.map(\.id))) ?? []
            let practiceIds = Array(Set((monthRows + weekRows).map(\.id)))
            async let audienceRows = CalendarService.audiences(ofPractices: practiceIds)
            async let responseRows = CalendarService.responses(toPractices: practiceIds)
            async let eventAudienceRows = CalendarService.audiences(ofEvents: eventRows.map(\.id))
            async let eventResponseRows = CalendarService.eventResponses(eventRows.map(\.id))
            if let found = await foundNames {
                authorNames.merge(found) { _, new in new }
            }
            waterBoats = Dictionary(grouping: await boatRows, by: \.sessionId)
            let (audiences, answers, eventAudienceMap, eventAnswers) = try await (audienceRows, responseRows, eventAudienceRows, eventResponseRows)
            practiceAudiences = audiences
            responses = Dictionary(grouping: answers, by: \.practiceId)
            eventAudiences = eventAudienceMap
            eventResponses = Dictionary(grouping: eventAnswers, by: \.eventId)
            errorMessage = nil
        } catch {
            errorMessage = "Couldn’t load the calendar. \(error.localizedDescription)"
        }
        hasLoaded = true
    }

    /// The club's squads; nil without a club, so the ones shown stay.
    private static func squads(ofClub clubId: UUID?) async throws -> [Squad]? {
        guard let clubId else { return nil }
        return try await CoachingService.squads(of: clubId)
    }
}
