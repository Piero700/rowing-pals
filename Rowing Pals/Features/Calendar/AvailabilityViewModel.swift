//
//  AvailabilityViewModel.swift
//  Rowing Pals
//

import Foundation

/// Who's available (CoachAvailability; decision 68, by group since decision 123): this week's or
/// next week's practices for every rower in four groups, how many can and can't make each, then
/// the picked session's Available list by group, and the races coming up.
@MainActor
@Observable
final class AvailabilityViewModel {
    enum Week: Int { case this, next }

    var week: Week = .next {
        didSet { if week != oldValue { selectedId = nil; Task { await load() } } }
    }
    var selectedId: UUID?
    /// Groups closed in the week grid and in the Available list; kept while the screen is up.
    private(set) var closedWeekGroups: Set<RowerGroup> = []
    private(set) var closedListGroups: Set<RowerGroup> = []

    /// A practice's column heading in the week grid: "Mon" over "AM".
    struct ColumnLabel: Equatable {
        let day: String
        let part: String
    }

    private(set) var weekStart: WeekStart = .monday
    private(set) var practices: [Practice] = []
    private(set) var audiences: [UUID: Set<UUID>] = [:]
    private(set) var responses: [UUID: [PracticeResponse]] = [:]
    private(set) var members: [ClubMember] = []
    private(set) var events: [ClubEvent] = []
    private(set) var eventAudiences: [UUID: Set<UUID>] = [:]
    private(set) var eventResponses: [UUID: [EventResponse]] = [:]
    /// Crews asked for, newest first, by session (decision 131).
    private(set) var crewRequests: [UUID: [CrewRequest]] = [:]
    /// False until docs/migrations/2026-12-15-attendance-and-crews.sql has run.
    private(set) var canAskForCrews = false
    private(set) var hasLoaded = false
    var errorMessage: String?

    var calendar: Calendar { weekStart.calendar() }

    var days: [Date] {
        let start = CalendarRules.weekStart(of: Date(), calendar: calendar)
        let first = week == .this ? start : (calendar.date(byAdding: .day, value: 7, to: start) ?? start)
        return CalendarRules.days(ofWeekStarting: first, calendar: calendar)
    }

    /// Everyone this week's practices are for.
    var everyone: Set<UUID> { audiences.values.reduce(into: Set<UUID>()) { $0.formUnion($1) } }

    var answeredCount: Int {
        let answered = Set(responses.values.flatMap { $0 }.filter { $0.answer != nil }.map(\.userId))
        return everyone.intersection(answered).count
    }

    /// "Mon 19 – Sun 25 Oct · 21 of 27 rowers have answered · All squads".
    var caption: String {
        guard let first = days.first, let last = days.last else { return "" }
        let range = "\(CalendarRules.dayLabel(first, calendar: calendar)) – \(CalendarRules.dayLabel(last, calendar: calendar))"
        guard !practices.isEmpty else { return range }
        return "\(range) · \(answeredCount) of \(everyone.count) rower\(everyone.count == 1 ? "" : "s") have answered · All squads"
    }

    var selected: Practice? {
        practices.first { $0.id == selectedId } ?? practices.first { $0.endsAt > Date() } ?? practices.first
    }

    func counts(for practice: Practice) -> CalendarRules.Counts {
        CalendarRules.counts(audience: audiences[practice.id] ?? [], responses: responses[practice.id] ?? [])
    }

    /// Everyone the practice is for, by name.
    func audienceMembers(for practice: Practice) -> [ClubMember] {
        let audience = audiences[practice.id] ?? []
        return members.filter { audience.contains($0.id) }
    }

    func audienceCount(for practice: Practice) -> Int { audiences[practice.id]?.count ?? 0 }

    /// "Mon 06:30".
    func glanceLabel(_ practice: Practice) -> String {
        "\(CalendarRules.dayLabel(practice.startsAt, calendar: calendar).split(separator: " ").first ?? "") \(CalendarRules.time(practice.startsAt, calendar: calendar))"
    }

    /// The week's rowers by group, a tick per practice.
    var weekGroups: [AvailabilityRules.WeekGroup] {
        AvailabilityRules.weekGroups(members: members, practices: practices, audiences: audiences, responses: responses)
    }

    /// Only those who can make `practice`, by group.
    func availableGroups(for practice: Practice) -> [AvailabilityRules.ListGroup] {
        AvailabilityRules.availableGroups(for: practice, members: members, audience: audiences[practice.id] ?? [],
                                          responses: responses[practice.id] ?? [])
    }

    func toggleWeek(_ group: RowerGroup) { closedWeekGroups.formSymmetricDifference([group]) }

    func toggleList(_ group: RowerGroup) { closedListGroups.formSymmetricDifference([group]) }

    func columnLabel(_ practice: Practice) -> ColumnLabel {
        let day = CalendarRules.dayLabel(practice.startsAt, calendar: calendar).split(separator: " ").first.map(String.init) ?? ""
        let hour = calendar.component(.hour, from: practice.startsAt)
        return ColumnLabel(day: day, part: hour < 12 ? "AM" : "PM")
    }

    func counts(for event: ClubEvent) -> CalendarRules.Counts {
        CalendarRules.counts(audience: eventAudiences[event.id] ?? [], eventResponses: eventResponses[event.id] ?? [])
    }

    func load() async {
        weekStart = await CalendarService.weekStart()
        let days = self.days
        guard let first = days.first, let last = days.last,
              let end = calendar.date(byAdding: .day, value: 1, to: last) else { return }
        do {
            async let practicesTask = CalendarService.clubPractices(from: first, to: end)
            async let membersTask = CalendarService.members()
            async let eventsTask = CalendarService.clubEvents(fromDay: WorkoutRules.dayText(calendar.startOfDay(for: Date()), calendar: calendar))
            let (allPractices, members, allEvents) = try await (practicesTask, membersTask, eventsTask)
            let practices = allPractices.filter { !$0.cancelled }.sorted { $0.startsAt < $1.startsAt }
            let ids = practices.map(\.id)
            async let audiencesTask = CalendarService.audiences(ofPractices: ids)
            async let responsesTask = CalendarService.responses(toPractices: ids)
            let events = allEvents.filter(\.asksAvailability)
            let eventIds = events.map(\.id)
            async let eventAudiencesTask = CalendarService.audiences(ofEvents: eventIds)
            async let eventResponsesTask = CalendarService.eventResponses(eventIds)
            async let requestsTask = try? CrewRequestService.requests(forPractices: ids)
            let (audiences, responses, eventAudiences, eventResponses) =
                try await (audiencesTask, responsesTask, eventAudiencesTask, eventResponsesTask)
            let requests = await requestsTask
            canAskForCrews = requests != nil
            crewRequests = Dictionary(grouping: requests ?? [], by: \.practiceId)
            self.practices = practices
            self.members = members
            self.audiences = audiences
            self.responses = Dictionary(grouping: responses, by: \.practiceId)
            self.events = events
            self.eventAudiences = eventAudiences
            self.eventResponses = Dictionary(grouping: eventResponses, by: \.eventId)
            errorMessage = nil
        } catch {
            errorMessage = "Couldn’t load availability. \(error.localizedDescription)"
        }
        hasLoaded = true
    }
}
