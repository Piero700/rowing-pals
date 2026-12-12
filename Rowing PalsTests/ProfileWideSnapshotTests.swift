//
//  ProfileWideSnapshotTests.swift
//  Rowing PalsTests
//

import SwiftUI
import Testing
@testable import Rowing_Pals

/// Renders the wide Profile and the wide rower Calendar with sample data to PNGs, at the unfolded
/// Duo's window (867 pt wide after the right safe area, 669 pt tall), to check the columns fit
/// without a rower's account. Writes to $TMPDIR (or $RP_SNAPSHOT_DIR) as profile-wide-*.png.
@MainActor
struct ProfileWideSnapshotTests {
    private static let size = CGSize(width: 867, height: 669)

    // MARK: - Profile

    private static func profileModel(other: Bool) -> ProfileViewModel {
        let model = ProfileViewModel()
        model.isOwnProfile = !other
        model.profileUserId = UUID()
        model.displayName = other ? "Ravi Chakraborty-Wellington" : "Piero Ciobanu"
        model.username = other ? "ravi" : "piero"
        model.clubName = "Durham University Boat Club"
        model.clubIsVerified = true
        model.categoryLabel = "senior"
        model.followerCount = 214
        model.followingCount = 98
        model.streakDays = 9
        model.seasonSessionCount = 41
        model.weekSessionCount = 4
        model.isPrivateAccount = false
        let results: [(String, Int, Int)] = [("500m", 500, 84_900), ("1k", 1000, 181_200), ("2k", 2000, 395_200),
                                              ("5k", 5000, 1_068_000), ("6k", 6000, 1_300_300), ("10k", 10_000, 2_232_000),
                                              ("30min", 8104, 1_800_000), ("60min", 15_220, 3_600_000)]
        model.pbTiles = StandardTest.all.map { test in
            if let result = results.first(where: { $0.0 == test.key }) {
                return ProfileViewModel.PBTile(test: test, distanceM: result.1, timeMs: result.2, splitMs: 100_000, setAt: Date())
            }
            return ProfileViewModel.PBTile(test: test, distanceM: nil, timeMs: nil, splitMs: nil, setAt: nil)
        }
        let amounts = [42_000, 55_000, 48_000, 61_000, 30_000, 72_000, 66_000, 58_000, 80_000, 74_000, 91_000, 116_300]
        model.weeklyVolumes = amounts.enumerated().map { index, metres in
            ProfileViewModel.WeeklyVolume(weekStart: Date().addingTimeInterval(Double(index - 11) * 7 * 86_400),
                                          distanceM: metres, isCurrentWeek: index == 11)
        }
        model.photos = (0..<30).map { ProfileViewModel.ProfilePhoto(id: UUID(), distanceM: 4_000 + $0 * 250, monitorPath: nil, isPrivate: $0 == 3) }
        model.isLoadingPredictions = false
        return model
    }

    /// The wide content under the header, for the pill's other options (ProfileView holds the selection).
    private static func wideScroll(tab: ProfileWideTab) -> some View {
        ProfileWideContent(viewModel: profileModel(other: false), isOtherRower: false,
                           tab: .constant(tab), onOpenTest: { _ in }, onShowAllPBs: {},
                           onExplain: { _ in }, onDelete: { _ in })
            .padding(.horizontal, Tokens.Spacing.screen)
            .safeAreaInset(edge: .top, spacing: 0) { ProfileHeaderBar {} }
    }

    @Test func rendersWideProfile() throws {
        try Self.render(ProfileView(viewModel: Self.profileModel(other: false)), name: "own-bests")
        try Self.render(ProfileView(viewing: UUID(), viewModel: Self.profileModel(other: true)), name: "other")
        try Self.render(Self.wideScroll(tab: .posts), name: "own-posts")
        try Self.render(Self.wideScroll(tab: .more), name: "own-more")
        try Self.render(ProfileView(viewModel: Self.profileModel(other: false))
            .dynamicTypeSize(.xxxLarge), name: "own-bests-xl")
    }

    // MARK: - Rower Calendar

    private static var week: (practices: [Practice], events: [ClubEvent], water: [RowerCalendarViewModel.WaterRow]) {
        let calendar = WeekStart.monday.calendar()
        let monday = CalendarRules.weekStart(of: Date(), calendar: calendar)
        func at(_ day: Int, _ hour: Int, _ minute: Int = 0) -> Date {
            calendar.date(byAdding: DateComponents(day: day, hour: hour, minute: minute), to: monday) ?? monday
        }
        func practice(_ day: Int, _ hour: Int, title: String?, place: String?) -> Practice {
            Practice(id: UUID(), clubId: UUID(), seriesId: nil, startsAt: at(day, hour), endsAt: at(day, hour + 1, 30),
                     title: title, place: place, cancelled: false)
        }
        let practices = [practice(0, 6, title: "Morning erg", place: "Boathouse"),
                         practice(0, 18, title: "Evening erg", place: "Performance gym"),
                         practice(2, 6, title: "Steady state", place: "Boathouse"),
                         practice(4, 17, title: "Full crew technique session", place: "Riverside boathouse, Elvet Bridge")]
        let event = ClubEvent(id: UUID(), clubId: UUID(), kind: .race, name: "Durham Regatta", firstDay: "2026-12-19",
                              lastDay: "2026-12-20", place: "Durham", note: "Boats leave the boathouse at 7:00")
        let session = WaterSession(id: UUID(), clubId: UUID(), practiceId: nil, eventId: nil, title: "Water session",
                                   startsAt: at(5, 8), endsAt: at(5, 10), meetAt: nil, plan: nil, createdBy: nil)
        return (practices, [event], [.init(session: session, myBoat: nil, mySeat: nil, boatCount: 3)])
    }

    private static func calendarModel(_ week: (practices: [Practice], events: [ClubEvent], water: [RowerCalendarViewModel.WaterRow])) -> RowerCalendarViewModel {
        let model = RowerCalendarViewModel()
        model.seed(practices: week.practices, answers: [week.practices[0].id: .going, week.practices[2].id: .cant],
                   events: week.events, water: week.water)
        return model
    }

    @Test func rendersWideCalendar() throws {
        let week = Self.week
        let model = Self.calendarModel(week)
        let practice = week.practices[0]
        let detail = RowerPracticeViewModel(practiceId: practice.id)
        detail.seed(practice: practice, answer: .going)
        let split = HStack(alignment: .top, spacing: Tokens.Wide.paneGap) {
            RowerCalendarView(viewModel: model)
                .frame(width: Tokens.Wide.listPaneWidth)
                .environment(\.selectedDetailRoute, .practice(practice.id))
            RowerPracticeView(viewModel: detail)
                .environment(\.isDetailPane, true)
        }
        try Self.render(split, name: "calendar")
        // The same list, with the race open beside it.
        let eventModel = EventViewModel(eventId: week.events[0].id)
        eventModel.seed(event: week.events[0], answer: nil)
        let race = HStack(alignment: .top, spacing: Tokens.Wide.paneGap) {
            RowerCalendarView(viewModel: model)
                .frame(width: Tokens.Wide.listPaneWidth)
                .environment(\.selectedDetailRoute, .event(week.events[0].id))
            EventView(viewModel: eventModel)
                .environment(\.isDetailPane, true)
        }
        try Self.render(race, name: "calendar-race")
    }

    // MARK: - Rendering

    private static func render(_ content: some View, name: String) throws {
        for scheme in [ColorScheme.dark, .light] {
            let view = content
                .frame(width: size.width, height: size.height)
                .background(Tokens.Base.ground)
                .environment(\.colorScheme, scheme)
                .environment(\.layoutWidth, .wide)
                .environment(FloatingBarVisibility())
            let host = UIHostingController(rootView: view)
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
            let url = folder.appendingPathComponent("profile-wide-\(name)-\(scheme == .dark ? "dark" : "light").png")
            try #require(image.pngData()).write(to: url)
            print("Profile snapshot: \(url.path)")
            window.isHidden = true
        }
    }
}
