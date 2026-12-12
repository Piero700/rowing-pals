//
//  RankingsWideSnapshotTests.swift
//  Rowing PalsTests
//

import SwiftUI
import Testing
@testable import Rowing_Pals

/// Renders the wide Rankings screens with sample data to PNGs — Test results' list beside the
/// phone's board, Volume's controls with the Filters pill wrapping, Challenges two across — to check
/// they fit the unfolded Duo without a club's data. Writes to $TMPDIR/rankings-wide-*.png.
@MainActor
struct RankingsWideSnapshotTests {
    /// The Duo's window less its right safe area.
    private static let width: CGFloat = 867

    /// The Duo's window height under the Rankings title.
    private static let height: CGFloat = 560

    private static func testRow(_ rank: Int, _ name: String, club: String? = "UEA Boat Club", time: String, split: String,
                                date: String, entered: Bool = false, pb: Bool = false,
                                category: RowerCategory = .senior) -> TestLeaderboardViewModel.Row {
        TestLeaderboardViewModel.Row(
            id: UUID(), rank: rank, name: name, club: club, clubIsVerified: rank % 2 == 0, primaryValue: time,
            splitValue: split, category: category, dateLabel: date, isRecentPB: pb,
            isEntered: entered, streakDays: rank * 3)
    }

    /// The board column's contents as `TestsWideBoardColumn` lays them out, with sample rows.
    private var testBoard: some View {
        let board = TestLeaderboardViewModel(test: StandardTest.all[2])
        board.rows = [
            Self.testRow(1, "Ravi Chakraborty-Wellington", time: "6:18.0", split: "1:34.6", date: "2 Dec", pb: true),
            Self.testRow(2, "Ben", time: "6:22.9", split: "1:35.7", date: "28 Nov"),
            Self.testRow(3, "Lucy", club: "Durham University Boat Club", time: "6:29.0", split: "1:37.3", date: "22 Dec", category: .novice),
            Self.testRow(4, "Piero", time: "6:35.2", split: "1:38.8", date: "14 Nov", entered: true),
            Self.testRow(5, "Jack", club: nil, time: "6:40.3", split: "1:40.1", date: "5 Dec"),
        ]
        return VStack(alignment: .leading, spacing: Tokens.Spacing.gap) {
            Text("2k").textStyle(Typography.cardTitle).foregroundStyle(Tokens.Ink.primary)
            RankingsFiltersPill(text: "Senior men · My club") {}
            TestLeaderboardList(viewModel: board)
            Spacer(minLength: 0)
        }
        .padding(.trailing, Tokens.Spacing.screen)
        .padding(.top, Tokens.Spacing.caption)
        .frame(maxWidth: .infinity)
    }

    private var testList: some View {
        let viewModel = TestsViewModel()
        let values = ["1:38.5", "3:35.4", "6:35.2", nil, "21:30.1", nil, "8,104 m", nil, "15,230 m"]
        viewModel.tiles = StandardTest.all.enumerated().map {
            TestsViewModel.Tile(test: $0.element, displayValue: values[$0.offset % values.count],
                                predicted: $0.offset == 2 ? "6:31.0" : nil)
        }
        viewModel.groupCaption = "Senior men · My club"
        viewModel.groupBests = [
            GroupBest(test: StandardTest.all[2], leader: .init(userId: UUID(), name: "Ravi", timeMs: 378_000),
                      leaderIsViewer: false, standing: "You're 17.2s behind"),
            GroupBest(test: StandardTest.all[3], leader: nil, leaderIsViewer: false, standing: "No results in your group yet"),
        ]
        return TestsWideListColumn(viewModel: viewModel, selectedKey: "2k", reselects: 0, onSelect: { _ in }, onAddTest: {})
            .frame(width: Tokens.Wide.rankingsListWidth)
    }

    /// Volume's left column: the period, then the Filters pill (a long group wraps) and the count.
    private var volumeControls: some View {
        VStack(alignment: .leading, spacing: Tokens.Spacing.loose) {
            PillSegmentedControl(options: MetresLeaderboardViewModel.Period.allCases.map(\.label), selection: .constant(0))
            VStack(alignment: .leading, spacing: Tokens.Spacing.tight) {
                RankingsFiltersPill(text: "Novice women · Following", wraps: true) {}
                RankingsFiltersPill(text: "All · My club", wraps: true) {}
                Text("12 rowers").textStyle(Typography.meta).tabularNumerals().foregroundStyle(Tokens.Ink.secondary)
            }
            Spacer(minLength: 0)
        }
        .padding(.leading, Tokens.Spacing.screen)
        .frame(width: Tokens.Wide.rankingsListWidth)
    }

    private var challenges: some View {
        let viewModel = ChallengesViewModel()
        let club = UUID()
        func day(_ offset: Int) -> String {
            let date = Calendar.current.date(byAdding: .day, value: offset, to: Date()) ?? Date()
            let formatter = DateFormatter()
            formatter.dateFormat = "yyyy-MM-dd"
            return formatter.string(from: date)
        }
        viewModel.seed(challenges: [
            Challenge(id: UUID(), clubId: club, kind: .target, title: "December 100k", targetM: 100_000,
                      startsOn: day(-11), endsOn: day(19)),
            Challenge(id: UUID(), clubId: club, kind: .clubTotal, title: "Row to Henley and back again before Christmas",
                      targetM: 2_000_000, startsOn: day(-5), endsOn: day(12)),
            Challenge(id: UUID(), clubId: club, kind: .squads, title: "Squad against squad", targetM: nil,
                      squadIds: [UUID(), UUID(), UUID()], startsOn: day(-2), endsOn: day(5)),
            Challenge(id: UUID(), clubId: club, kind: .target, title: "January 50k", targetM: 50_000,
                      startsOn: day(20), endsOn: day(50)),
            Challenge(id: UUID(), clubId: club, kind: .clubTotal, title: "November total", targetM: 1_000_000,
                      startsOn: day(-41), endsOn: day(-12)),
        ])
        return ChallengesView(viewModel: viewModel)
    }

    @Test func rendersWideRankings() throws {
        try Self.render(HStack(alignment: .top, spacing: Tokens.Wide.paneGap) { testList; testBoard }, name: "tests")
        try Self.render(HStack(alignment: .top, spacing: Tokens.Wide.paneGap) {
            volumeControls; Color.clear
        }, name: "volume")
        try Self.render(challenges, name: "challenges")
    }

    private static func render(_ content: some View, name: String) throws {
        for scheme in [ColorScheme.dark, .light] {
            let view = content
                .padding(.vertical, Tokens.Spacing.screen)
                .frame(width: width, alignment: .leading)
                .background(Tokens.Base.ground)
                .environment(\.colorScheme, scheme)
                .environment(\.layoutWidth, .wide)
                .environment(FloatingBarVisibility())
                .ignoresSafeArea()
            let host = UIHostingController(rootView: view)
            host.safeAreaRegions = []
            let size = CGSize(width: width, height: height)
            let scene = try #require(UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first)
            let window = UIWindow(windowScene: scene)
            window.frame = CGRect(origin: .zero, size: size)
            window.overrideUserInterfaceStyle = scheme == .dark ? .dark : .light
            window.rootViewController = host
            window.makeKeyAndVisible()
            for _ in 0..<6 { RunLoop.main.run(until: Date().addingTimeInterval(0.1)) }
            let image = UIGraphicsImageRenderer(size: size).image { _ in
                window.drawHierarchy(in: window.bounds, afterScreenUpdates: true)
            }
            // TEST_RUNNER_RP_SNAPSHOT_DIR keeps the images from a cloned simulator.
            let folder = ProcessInfo.processInfo.environment["RP_SNAPSHOT_DIR"].map { URL(fileURLWithPath: $0) }
                ?? FileManager.default.temporaryDirectory
            let url = folder.appendingPathComponent("rankings-wide-\(name)-\(scheme == .dark ? "dark" : "light").png")
            try #require(image.pngData()).write(to: url)
            print("Rankings snapshot: \(url.path)")
            window.isHidden = true
        }
    }
}
