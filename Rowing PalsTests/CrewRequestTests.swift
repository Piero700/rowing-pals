//
//  CrewRequestTests.swift
//  Rowing PalsTests
//

import SwiftUI
import Testing
@testable import Rowing_Pals

/// Asking for a crew, the weekly question's day, and a cox's boats (decision 131).
@MainActor
struct CrewRequestTests {
    private static let calendar = WeekStart.monday.calendar()

    private static func date(_ day: Int, _ hour: Int) throws -> Date {
        try #require(calendar.date(from: DateComponents(year: 2026, month: 12, day: day, hour: hour)))
    }

    private static func response(_ user: UUID, _ answer: PracticeAnswer?) -> PracticeResponse {
        PracticeResponse(practiceId: UUID(), userId: user, answer: answer, reason: nil, checkedInAt: nil)
    }

    // MARK: - Words

    @Test func asksInThePlainWordsTheAlertUses() throws {
        let now = try Self.date(15, 12)
        #expect(CrewRequestRules.question(.eight, startsAt: try Self.date(16, 6), now: now, calendar: Self.calendar)
            == "We want to send out an 8 tomorrow at 06:00. Are you available?")
        #expect(CrewRequestRules.question(.coxedFour, startsAt: try Self.date(15, 18), now: now, calendar: Self.calendar)
            == "We want to send out a coxed 4 today at 18:00. Are you available?")
        #expect(CrewRequestRules.question(.single, startsAt: try Self.date(19, 8), now: now, calendar: Self.calendar)
            == "We want to send out a single on Sat 19 Dec at 08:00. Are you available?")
    }

    // MARK: - Counts and picks

    @Test func countsOnlyTheRowersAsked() {
        let ids = (0..<4).map { _ in UUID() }
        let request = CrewRequest(id: UUID(), practiceId: UUID(), boatType: .eight, askedAt: Date(), rowerIds: Array(ids.prefix(3)))
        let responses = [Self.response(ids[0], .going), Self.response(ids[1], .cant), Self.response(ids[3], .going)]
        #expect(CrewRequestRules.summary(request, responses: responses) == "1 of 3 available · 1 no answer")
        let all = responses + [Self.response(ids[2], .going)]
        #expect(CrewRequestRules.summary(request, responses: all) == "2 of 3 available")
    }

    @Test func startsWithThoseWhoHaventAnswered() {
        let members = ["A", "B", "C"].map { ClubMember(id: UUID(), displayName: $0) }
        // A checked in with no answer still counts as not answered.
        let responses = [Self.response(members[0].id, .going), Self.response(members[1].id, nil)]
        #expect(CrewRequestRules.startingPicks(members: members, responses: responses) == [members[1].id, members[2].id])
    }

    @Test func decodesARequestWithItsRowers() throws {
        let json = """
        {"id":"6F9619FF-8B86-D011-B42D-00C04FC964FF","practice_id":"6F9619FF-8B86-D011-B42D-00C04FC964F0",
         "boat_type":"8+","asked_at":"2026-12-15T12:00:00Z",
         "crew_request_rowers":[{"user_id":"6F9619FF-8B86-D011-B42D-00C04FC964F1"}]}
        """
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .iso8601
        let request = try decoder.decode(CrewRequest.self, from: Data(json.utf8))
        #expect(request.boatType == .eight)
        #expect(request.rowerIds.count == 1)
    }

    // MARK: - The weekly question's day

    @Test func offIsStoredAsNothing() {
        #expect(AvailabilityDay(stored: nil) == .never)
        #expect(AvailabilityDay(stored: 5) == .friday)
        #expect(AvailabilityDay.never.stored == nil)
        #expect(AvailabilityDay.sunday.stored == 7)
    }

    // MARK: - A cox's boats

    @Test func aCoxCanChooseButOnlyAPlainCoxHidesTheOthers() {
        #expect(WaterCalendarScope.canChoose(isCoach: false, clubRole: .member, side: .cox))
        #expect(!WaterCalendarScope.canChoose(isCoach: false, clubRole: .member, side: .stroke))
        #expect(WaterCalendarScope.isCoxOnly(isCoach: false, clubRole: .member, side: .cox))
        #expect(!WaterCalendarScope.isCoxOnly(isCoach: true, clubRole: .member, side: .cox))
        #expect(!WaterCalendarScope.isCoxOnly(isCoach: false, clubRole: .admin, side: .cox))
        #expect(WaterCalendarScope.resolved(.club, isCoach: false, clubRole: .member, side: .cox) == .club)
        #expect(WaterCalendarScope.resolved(.club, isCoach: false, clubRole: .member, side: .bow) == .mine)
    }

    private static func coxModel() throws -> RowerCalendarViewModel {
        let monday = CalendarRules.weekStart(of: Date(), calendar: calendar)
        func at(_ day: Int, _ hour: Int) -> Date {
            calendar.date(byAdding: DateComponents(day: day, hour: hour), to: monday) ?? monday
        }
        func session(_ day: Int, _ hour: Int, _ title: String) -> WaterSession {
            WaterSession(id: UUID(), clubId: UUID(), practiceId: nil, eventId: nil, title: title,
                         startsAt: at(day, hour), endsAt: at(day, hour + 2), meetAt: nil, plan: nil, createdBy: nil)
        }
        let saturday = session(5, 8, "Outing")
        let mine = SessionBoat(id: UUID(), sessionId: saturday.id, name: "M1 eight", boatType: .eight, rigging: .stroke, seats: [])
        let model = RowerCalendarViewModel()
        model.seed(practices: [], answers: [:], events: [], water: [
            .init(session: saturday, myBoat: mine, mySeat: 0, boatCount: 3, otherBoats: ["W1 eight", "Novice four"]),
            .init(session: session(2, 6, "Steady state"), myBoat: nil, mySeat: nil, boatCount: 2, otherBoats: ["M1 four", "W2 four"]),
            .init(session: session(8, 6, "Next week"), myBoat: nil, mySeat: nil, boatCount: 1, otherBoats: ["M2 eight"])
        ], isCox: true)
        return model
    }

    @Test func boatsThisWeekIsTheOpenWeekInOrder() throws {
        let model = try Self.coxModel()
        #expect(model.waterInOpenWeek.map(\.session.title) == ["Steady state", "Outing"])
        #expect(model.waterInOpenWeek.map(\.otherBoatsLine) == ["Out: M1 four, W2 four", "Also out: W1 eight, Novice four"])
    }

    // MARK: - Pictures

    @Test func rendersTheScreens() throws {
        try Self.render(RowerCalendarView(viewModel: Self.coxModel()), name: "cox-calendar", height: 1300)

        let names: [(String, RowerGender, RowerCategory, RowingSide)] = [
            ("Adam Shaw", .male, .senior, .stroke), ("Ben Osei", .male, .senior, .bow), ("Callum Reid", .male, .senior, .cox),
            ("Dana Fox", .female, .novice, .bow), ("Ella Grant", .female, .novice, .stroke)
        ]
        let members = names.map { ClubMember(id: UUID(), displayName: $0.0, side: $0.3, gender: $0.1, category: $0.2) }
        let start = try #require(Self.calendar.date(byAdding: .day, value: 1, to: Date()))
        let practice = Practice(id: UUID(), clubId: UUID(), seriesId: nil, startsAt: start, endsAt: start.addingTimeInterval(5400),
                                title: "Water", place: "Boathouse")
        let responses = [Self.response(members[0].id, .going), Self.response(members[3].id, .cant)]
        try Self.render(AskCrewView(practice: practice, members: members, responses: responses, calendar: Self.calendar, onSent: {}),
                        name: "ask-crew", height: 1000)

        let request = CrewRequest(id: UUID(), practiceId: practice.id, boatType: .eight, askedAt: Date(), rowerIds: members.map(\.id))
        try Self.render(CrewRequestCard(request: request, members: members, responses: responses, isOpen: true).padding(),
                        name: "crew-card", height: 400)

        let detail = RowerPracticeViewModel(practiceId: practice.id)
        detail.seed(practice: practice, answer: nil, crewRequest: request)
        try Self.render(RowerPracticeView(viewModel: detail), name: "crew-question", height: 874)

        // A note with Available (decision 133): the rower's box, and how their coach reads it.
        let noted = RowerPracticeViewModel(practiceId: practice.id)
        noted.seed(practice: practice, answer: .going)
        noted.reason = "Can only do the first hour"
        try Self.render(RowerPracticeView(viewModel: noted), name: "note", height: 874)
        let notes = ["Can only do the first hour, then I have to leave for a lecture across town", nil, "Back by 4"]
        let people = zip(members, notes).map { AnswerListCard.Person(member: $0, detail: $0.side == .cox ? nil : $0.side?.label, note: $1) }
        try Self.render(VStack(spacing: 0) {
            AvailabilityGroupList(group: .init(group: .seniorMen, people: people, size: 5), isOpen: true, onToggle: {}, onOpen: { _ in })
            AnswerListCard(title: "Can race", people: people)
        }.padding(), name: "note-coach", height: 700)
    }

    private static func render(_ content: some View, name: String, height: CGFloat) throws {
        let size = CGSize(width: 402, height: height)
        for scheme in [ColorScheme.dark, .light] {
            let host = UIHostingController(rootView: content
                .frame(width: size.width, height: size.height, alignment: .top)
                .background(Tokens.Base.ground)
                .environment(\.colorScheme, scheme)
                .environment(FloatingBarVisibility()))
            host.safeAreaRegions = []
            let scene = try #require(UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first)
            let window = UIWindow(windowScene: scene)
            window.frame = CGRect(origin: .zero, size: size)
            window.overrideUserInterfaceStyle = scheme == .dark ? .dark : .light
            window.rootViewController = host
            window.makeKeyAndVisible()
            for _ in 0..<10 { RunLoop.main.run(until: Date().addingTimeInterval(0.1)) }
            let image = UIGraphicsImageRenderer(size: size).image { _ in
                window.drawHierarchy(in: window.bounds, afterScreenUpdates: true)
            }
            let folder = ProcessInfo.processInfo.environment["RP_SNAPSHOT_DIR"].map { URL(fileURLWithPath: $0) }
                ?? FileManager.default.temporaryDirectory
            try #require(image.pngData()).write(to: folder.appendingPathComponent("crew-\(name)-\(scheme == .dark ? "dark" : "light").png"))
            window.isHidden = true
        }
    }
}
