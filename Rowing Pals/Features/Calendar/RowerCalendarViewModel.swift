//
//  RowerCalendarViewModel.swift
//  Rowing Pals
//

import Foundation

/// The rower's Calendar (RowerCalendar; decisions 68, 115): a month with one week opened — today's
/// by default — and the selected day's sessions with the rower's Available / Can't, the workouts
/// set for them, their water sessions and the club's races and events. Answers save at once; a
/// failed save puts the old answer back.
@MainActor
@Observable
final class RowerCalendarViewModel: MonthWithWeekOpen {
    /// A water session on a day (decision 79), with the rower's boat and seat in it if they have one.
    struct WaterRow: Identifiable {
        let session: WaterSession
        let myBoat: SessionBoat?
        let mySeat: Int?
        /// Boats in it (the whole club's view; 0 when only the rower's own are loaded).
        let boatCount: Int
        /// The other boats' names, in order, for a cox (decision 131); empty for anyone else.
        var otherBoats: [String] = []
        var id: UUID { session.id }

        /// "Also out: W1 eight, Novice four"; "Out: …" when they're in none of them.
        var otherBoatsLine: String? {
            guard !otherBoats.isEmpty else { return nil }
            return "\(myBoat == nil ? "Out" : "Also out"): \(otherBoats.joined(separator: ", "))"
        }

        /// "You’re at stroke in M1 four", "3 boats", "No boats yet".
        var detail: String {
            if let myBoat, let mySeat {
                return "\(BoatRules.seatPhrase(mySeat, type: myBoat.boatType)) \(myBoat.name)"
            }
            if boatCount == 0 { return "No boats yet" }
            return boatCount == 1 ? "1 boat" : "\(boatCount) boats"
        }

        /// Inside its practice (decision 123): your seat, else "Boats planned".
        var foldedDetail: String { myBoat == nil ? "Boats planned" : detail }
    }

    /// The first day of the month on show.
    private(set) var month: Date
    private(set) var selectedDay: Date
    /// The first day of the open week.
    private(set) var openWeekStart: Date
    private(set) var weekStart: WeekStart = .monday
    private(set) var clubName: String?
    private(set) var practices: [Practice] = []
    private(set) var workouts: [CoachWorkout] = []
    private(set) var answers: [UUID: PracticeAnswer] = [:]
    private(set) var reasons: [UUID: String] = [:]
    /// The register's marks for the rower's past sessions.
    private(set) var attendance: [UUID: RegisterMark] = [:]
    private(set) var events: [ClubEvent] = []
    private(set) var eventAnswers: [UUID: Bool] = [:]
    /// Water sessions (decision 79): the rower's own, or the whole club's for those who chose it in
    /// Settings.
    private(set) var water: [WaterRow] = []
    /// Their side is Cox: the week's boats show under the day (decision 131).
    private(set) var isCox = false
    private(set) var hasLoaded = false
    var errorMessage: String?
#if DEBUG
    /// Set by `seed`: `load` then leaves what was seeded alone.
    private var isSeeded = false
#endif

#if DEBUG
    /// For tests: shows these, and does not ask the server.
    /// `day` is the day picked (today's by default), its week opened.
    func seed(day: Date? = nil, practices: [Practice], answers: [UUID: PracticeAnswer], events: [ClubEvent],
              water: [WaterRow] = [], workouts: [CoachWorkout] = [], isCox: Bool = false) {
        isSeeded = true
        self.isCox = isCox
        if let day { select(day) }
        self.practices = practices
        self.answers = answers
        self.events = events
        self.water = water
        self.workouts = workouts
        hasLoaded = true
    }
#endif

    var calendar: Calendar { weekStart.calendar() }
    var today: Date { calendar.startOfDay(for: Date()) }

    init() {
        let calendar = WeekStart.monday.calendar()
        let today = calendar.startOfDay(for: Date())
        month = calendar.dateInterval(of: .month, for: today)?.start ?? today
        selectedDay = today
        openWeekStart = CalendarRules.weekStart(of: today, calendar: calendar)
    }

    // MARK: - The month

    var weeks: [[Date]] { CalendarRules.monthWeeks(containing: month, calendar: calendar) }

    /// True while the open week isn't this week: the month card offers Today.
    var isAwayFromToday: Bool {
        openWeekStart != CalendarRules.weekStart(of: today, calendar: calendar)
    }

    func isInMonth(_ day: Date) -> Bool {
        calendar.isDate(day, equalTo: month, toGranularity: .month)
    }

    /// Opens the week holding `day` and selects it; a day of the month either side moves the month.
    func select(_ day: Date) {
        let day = calendar.startOfDay(for: day)
        if !isInMonth(day) { month = calendar.dateInterval(of: .month, for: day)?.start ?? day }
        selectedDay = day
        openWeekStart = CalendarRules.weekStart(of: day, calendar: calendar)
    }

    /// The month before or after: today's week opens if it's in that month, else the week of the 1st.
    func moveMonth(by months: Int) {
        guard let moved = calendar.date(byAdding: .month, value: months, to: month) else { return }
        month = calendar.dateInterval(of: .month, for: moved)?.start ?? moved
        select(isInMonth(today) ? today : month)
    }

    func showMonth(by months: Int) {
        moveMonth(by: months)
    }

    func goToToday() {
        select(today)
    }

    // MARK: - A day

    func practices(on day: Date) -> [Practice] {
        practices.filter { calendar.isDate($0.startsAt, inSameDayAs: day) }
    }

    /// The day's water sessions that stand on their own; one planned for an open practice is shown
    /// inside that practice (decision 123).
    func water(on day: Date) -> [WaterRow] {
        water.filter { calendar.isDate($0.session.startsAt, inSameDayAs: day) && PracticeFold.owner(of: $0.session, in: practices) == nil }
    }

    /// The water sessions planned for `practice`, by start time.
    func water(in practice: Practice) -> [WaterRow] {
        let ids = PracticeFold.sessions(in: practice, from: water.map(\.session)).map(\.id)
        return ids.compactMap { id in water.first { $0.id == id } }
    }

    /// The open week's water sessions, by start time (a cox's Boats this week, decision 131).
    var waterInOpenWeek: [WaterRow] {
        guard let end = calendar.date(byAdding: .day, value: 7, to: openWeekStart) else { return [] }
        return water.filter { $0.session.startsAt >= openWeekStart && $0.session.startsAt < end }
            .sorted { $0.session.startsAt < $1.session.startsAt }
    }

    func events(on day: Date) -> [ClubEvent] {
        let dayText = WorkoutRules.dayText(day, calendar: calendar)
        return events.filter { CalendarRules.event($0, covers: dayText) }
    }

    /// Workouts set for `day` that sit inside `practice`'s time.
    func workouts(during practice: Practice) -> [CoachWorkout] {
        PracticeFold.workoutsInside(practice, from: workouts, calendar: calendar)
    }

    /// Workouts on `day` that don't sit inside one of its practices.
    func otherWorkouts(on day: Date) -> [CoachWorkout] {
        let dayText = WorkoutRules.dayText(day, calendar: calendar)
        let sessions = practices(on: day)
        return workouts.filter { workout in
            workout.workoutDate == dayText && !sessions.contains { workouts(during: $0).contains(workout) }
        }
    }

    /// How many things are on `day`: sessions, workouts set on their own, water sessions, events.
    func count(on day: Date) -> Int {
        practices(on: day).count + otherWorkouts(on: day).count + water(on: day).count + events(on: day).count
    }

    /// The day's chips in the open week: races and events first, then everything with a time.
    func chips(on day: Date) -> [RowerDayChipModel] {
        let now = Date()
        let isPastDay = day < today
        let races = events(on: day).map { event in
            let mark: RowerDayChipModel.Mark
            if event.asksAvailability {
                switch eventAnswers[event.id] {
                case .some(true): mark = .available
                case .some(false): mark = .cant
                case .none: mark = isPastDay ? .none : .open
                }
            } else {
                mark = .none
            }
            return RowerDayChipModel(time: nil, kind: event.kind == .race ? .race : .session(.calendar), mark: mark)
        }
        var timed: [(Date, RowerDayChipModel)] = practices(on: day).map { practice in
            let mark = RowerCalendarRules.mark(answer: answers[practice.id], attendance: attendance[practice.id],
                                               isPast: !CalendarRules.canAnswer(practice, now: now))
            return (practice.startsAt, RowerDayChipModel(time: CalendarRules.time(practice.startsAt, calendar: calendar),
                                                         kind: .session(RowerCalendarRules.icon(for: practice)), mark: mark))
        }
        timed += otherWorkouts(on: day).map { workout in
            let start = WorkoutRules.startDate(workout, calendar: calendar)
            return (start ?? day, RowerDayChipModel(time: start.map { CalendarRules.time($0, calendar: calendar) },
                                                    kind: .session(.stopwatch), mark: .none))
        }
        timed += water(on: day).map { row in
            (row.session.startsAt, RowerDayChipModel(time: CalendarRules.time(row.session.startsAt, calendar: calendar),
                                                     kind: .session(.water), mark: .none))
        }
        return RowerCalendarRules.orderedChips(races: races, timed: timed)
    }

    // MARK: - Say which sessions you can make (this week and next)

    private var bannerPractices: [Practice] {
        let start = CalendarRules.weekStart(of: today, calendar: calendar)
        let end = calendar.date(byAdding: .day, value: 14, to: start) ?? start
        return practices.filter { $0.startsAt >= start && $0.startsAt < end }
    }

    var bannerOpen: [Practice] { bannerPractices.filter { CalendarRules.canAnswer($0, now: Date()) } }
    var bannerAnswered: Int { bannerOpen.filter { answers[$0.id] != nil }.count }
    var bannerRest: [Practice] { CalendarRules.unanswered(bannerPractices, answers: answers, now: Date()) }

    // MARK: - Loading

    func load() async {
#if DEBUG
        guard !isSeeded else { return }
#endif
        let oldStart = weekStart
        weekStart = await CalendarService.weekStart()
        if weekStart != oldStart {
            openWeekStart = CalendarRules.weekStart(of: selectedDay, calendar: calendar)
        }
        clubName = try? await ViewerContext.shared.current().clubName
        let requested = month
        let calendar = calendar
        let thisWeek = CalendarRules.weekStart(of: today, calendar: calendar)
        let gridStart = weeks.first?.first ?? month
        let gridEnd = weeks.last?.last.flatMap { calendar.date(byAdding: .day, value: 1, to: $0) } ?? month
        // The grid, and always this week and next for the banner.
        let first = min(gridStart, thisWeek)
        let end = max(gridEnd, calendar.date(byAdding: .day, value: 14, to: thisWeek) ?? gridEnd)
        let lastDay = calendar.date(byAdding: .day, value: -1, to: end) ?? end
        do {
            async let practiceRows = CalendarService.myPractices(from: first, to: end)
            async let workoutRows = WorkoutService.mine(from: first, to: lastDay, calendar: calendar)
            async let eventRows = CalendarService.myEvents(fromDay: WorkoutRules.dayText(first, calendar: calendar))
            // Before the boats migration there are none; the rest of the Calendar carries on.
            async let waterRows = (try? await loadWater(from: first, to: end)) ?? []
            let (loadedPractices, loadedWorkouts, loadedEvents) = try await (practiceRows, workoutRows, eventRows)
            let kept = loadedPractices.filter { !$0.cancelled }
            let started = kept.filter { $0.startsAt < Date() }.map(\.id)
            async let responseRows = CalendarService.responses(toPractices: kept.map(\.id))
            async let eventResponseRows = CalendarService.eventResponses(loadedEvents.map(\.id))
            // Before a register is taken there are no marks; an error leaves the answers showing.
            async let markRows = (try? await CalendarService.marks(forPractices: started)) ?? []
            let (responses, eventResponses) = try await (responseRows, eventResponseRows)
            let marks = await markRows
            let loadedWater = await waterRows
            // A newer month was asked for while this one loaded: leave it to that load.
            guard month == requested else { return }
            let viewer = try? await ViewerContext.shared.current()
            let me = viewer?.userId
            isCox = viewer?.side == .cox
            practices = kept
            workouts = loadedWorkouts
            events = loadedEvents
            answers = Dictionary(responses.filter { $0.userId == me }.compactMap { r in r.answer.map { (r.practiceId, $0) } },
                                 uniquingKeysWith: { first, _ in first })
            reasons = Dictionary(responses.filter { $0.userId == me }.compactMap { r in r.reason.map { (r.practiceId, $0) } },
                                 uniquingKeysWith: { first, _ in first })
            attendance = Dictionary(marks.filter { $0.userId == me }.map { ($0.practiceId, $0.mark) },
                                    uniquingKeysWith: { first, _ in first })
            eventAnswers = Dictionary(eventResponses.filter { $0.userId == me }.map { ($0.eventId, $0.canCome) },
                                      uniquingKeysWith: { first, _ in first })
            water = loadedWater
            errorMessage = nil
        } catch {
            errorMessage = "Couldn’t load your calendar. \(error.localizedDescription)"
        }
        hasLoaded = true
    }

    /// The water sessions: the sent boats the rower is in, or — for a coach, owner, co-owner or admin
    /// who chose Whole club in Settings — every water session in the club (decision 79). A cox on Every
    /// boat gets the same, but the database sends them only published boats (decision 131).
    private func loadWater(from first: Date, to end: Date) async throws -> [WaterRow] {
        let viewer = try await ViewerContext.shared.current()
        let scope = WaterCalendarScope.resolved(.stored, isCoach: viewer.isCoach, clubRole: viewer.clubRole, side: viewer.side)
        switch scope {
        case .mine:
            return try await BoatService.myBoats(from: first)
                .filter { $0.session.startsAt < end }
                .map { pair in
                    WaterRow(session: pair.session, myBoat: pair.boat,
                             mySeat: pair.boat.seats.first { $0.userId == viewer.userId }?.seat, boatCount: 0)
                }
        case .club:
            let sessions = try await BoatService.sessions(from: first, to: end)
            let boats = try await BoatService.boats(ofSessions: sessions.map(\.id))
            return sessions.map { session in
                let inSession = boats.filter { $0.sessionId == session.id }
                let mine = inSession.first { boat in boat.seats.contains { $0.userId == viewer.userId } }
                return WaterRow(session: session, myBoat: mine,
                                mySeat: mine?.seats.first { $0.userId == viewer.userId }?.seat,
                                boatCount: inSession.count,
                                otherBoats: viewer.side == .cox ? inSession.filter { $0.isSent && $0.id != mine?.id }.map(\.name) : [])
            }
        }
    }

    // MARK: - Answering

    /// Answers one session. A changed answer drops the note given with the old one.
    func answer(_ practice: Practice, _ answer: PracticeAnswer) async {
        await save([practice], answer: answer)
    }

    /// "Available for the other N" — this week and next.
    func answerRestAvailable() async {
        await save(bannerRest, answer: .going)
    }

    func answer(_ event: ClubEvent, canCome: Bool) async {
        let old = eventAnswers[event.id]
        // The same answer again would lose the note given with it.
        guard old != canCome else { return }
        eventAnswers[event.id] = canCome
        do {
            try await CalendarService.respond(toEvent: event.id, canCome: canCome)
        } catch {
            eventAnswers[event.id] = old
            errorMessage = "Couldn’t save that. \(error.localizedDescription)"
        }
    }

    private func save(_ targets: [Practice], answer: PracticeAnswer) async {
        guard !targets.isEmpty else { return }
        let (old, oldReasons) = (answers, reasons)
        for practice in targets {
            reasons[practice.id] = CalendarRules.note(reasons[practice.id], from: answers[practice.id], to: answer)
            answers[practice.id] = answer
        }
        do {
            for practice in targets {
                try await CalendarService.respond(to: practice.id, answer: answer, reason: reasons[practice.id])
            }
            errorMessage = nil
        } catch {
            (answers, reasons) = (old, oldReasons)
            errorMessage = "Couldn’t save that. \(error.localizedDescription)"
        }
    }
}
