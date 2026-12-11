//
//  RankingsWideSnapshotTests.swift
//  Rowing PalsTests
//

import SwiftUI
import Testing
@testable import Rowing_Pals

/// Renders the wide Rankings screens' pieces with sample data to PNGs, to check the columns fit at
/// the unfolded Duo's width without a club's data. Writes to $TMPDIR/rankings-wide-*.png.
@MainActor
struct RankingsWideSnapshotTests {
    /// The Duo's window less its right safe area.
    private static let width: CGFloat = 867

    private static func testRow(_ rank: Int, _ name: String, club: String? = "UEA Boat Club", time: String, split: String,
                                rate: String, date: String, entered: Bool = false, pb: Bool = false,
                                category: RowerCategory = .senior) -> TestLeaderboardViewModel.Row {
        TestLeaderboardViewModel.Row(
            id: UUID(), rank: rank, name: name, club: club, clubIsVerified: rank % 2 == 0, primaryValue: time,
            splitValue: split, rateValue: rate, category: category, dateLabel: date, isRecentPB: pb,
            isEntered: entered, streakDays: rank * 3)
    }

    private var testBoard: some View {
        let rows = [
            Self.testRow(1, "Ravi Chakraborty-Wellington", time: "1:00:00.0", split: "1:34.6", rate: "33", date: "2 Dec", pb: true),
            Self.testRow(2, "Ben", time: "1:22:22.9", split: "1:35.7", rate: "32.5", date: "28 Nov"),
            Self.testRow(3, "Lucy", club: "Durham University Boat Club", time: "6:29.0", split: "1:37.3", rate: "31", date: "22 Dec", category: .novice),
            Self.testRow(4, "Piero", time: "6:35.2", split: "1:38.8", rate: "—", date: "14 Nov", entered: true),
            Self.testRow(5, "Jack", club: nil, time: "6:40.3", split: "1:40.1", rate: "30", date: "5 Dec"),
        ]
        return VStack(alignment: .leading, spacing: Tokens.Spacing.loose) {
            HStack {
                Text("2k").textStyle(Typography.cardTitle).foregroundStyle(Tokens.Ink.primary)
                Spacer()
                RankingsFiltersPill(text: "Senior men · My club") {}
            }
            GroupedSection {
                TestLeaderboardTableHeader(timeLabel: "Time", splitLabel: "Split")
                ForEach(rows) { row in
                    GroupedDivider()
                    TestLeaderboardTableRow(row: row, isViewer: row.rank == 4, showsLevel: true)
                }
            }
        }
        .padding(.trailing, Tokens.Spacing.screen)
        .frame(maxWidth: .infinity)
    }

    private var testList: some View {
        let tests = StandardTest.all
        let ranks: [Int?] = [nil, nil, 4, 12, 3, nil, 9, nil, 1]
        let values = ["1:38.5", "3:35.4", "6:35.2", "17:48.0", "21:30.1", "36:12.0", "8,104 m", "7,010 m", "15,230 m"]
        let tiles = tests.enumerated().map { TestsViewModel.Tile(test: $0.element, displayValue: values[$0.offset % values.count]) }
        return VStack(alignment: .leading, spacing: Tokens.Spacing.loose) {
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: Tokens.Spacing.gap), count: Tokens.Wide.testTileColumns),
                      spacing: Tokens.Spacing.gap) {
                ForEach(Array(tests.enumerated()), id: \.element.key) { index, test in
                    TestWideTile(label: test.label, rank: ranks[index % ranks.count], isSelected: test.key == "2k")
                }
                TestWideAddTile()
            }
            TestYourBestsCard(tiles: Array(tiles.prefix(4)), bests: Dictionary(uniqueKeysWithValues: tiles.prefix(4).map { ($0.test.key, $0.displayValue ?? "—") }))
        }
        .padding(.leading, Tokens.Spacing.screen)
        .frame(width: Tokens.Wide.rankingsListWidth)
    }

    private var volumeBoard: some View {
        func row(_ rank: Int, _ name: String, _ metres: Int, level: RowerCategory?, streak: Int, you: Bool = false)
            -> MetresLeaderboardViewModel.Row {
            MetresLeaderboardViewModel.Row(userId: UUID(), rank: rank, name: name, club: "UEA Boat Club", clubIsVerified: true,
                                           level: level, metres: metres, isCurrentUser: you, streakDays: streak)
        }
        let rows = [row(1, "Ravi Chakraborty-Wellington", 123_456, level: .senior, streak: 120),
                    row(2, "Ben", 98_210, level: .senior, streak: 14),
                    row(3, "Piero", 45_000, level: .novice, streak: 1, you: true),
                    row(4, "Jack", 12_340, level: nil, streak: 0)]
        return MetresLeaderboardTable(rows: rows, unit: .metres, periodLabel: "month")
            .padding(.trailing, Tokens.Spacing.screen)
            .frame(maxWidth: .infinity)
    }

    @Test func rendersWideRankings() throws {
        try Self.render(HStack(alignment: .top, spacing: Tokens.Wide.paneGap) { testList; testBoard }, name: "tests")
        try Self.render(HStack(alignment: .top, spacing: Tokens.Wide.paneGap) {
            Color.clear.frame(width: Tokens.Wide.rankingsListWidth, height: 1); volumeBoard
        }, name: "volume")
    }

    private static func render(_ content: some View, name: String) throws {
        for scheme in [ColorScheme.dark, .light] {
            let view = content
                .padding(.vertical, Tokens.Spacing.screen)
                .frame(width: width, alignment: .leading)
                .background(Tokens.Base.ground)
                .environment(\.colorScheme, scheme)
                .environment(\.layoutWidth, .wide)
                .ignoresSafeArea()
            let host = UIHostingController(rootView: view)
            host.safeAreaRegions = []
            let size = host.sizeThatFits(in: CGSize(width: width, height: 4000))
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
