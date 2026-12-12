//
//  ScreenStackDepthTests.swift
//  Rowing PalsTests
//

import Foundation
import SwiftUI
import Testing
@testable import Rowing_Pals

/// How much stack every screen needs the first time it's built. Settings crashed the app on the
/// iPhone (15 Nov 2026) because its view type was nested so deeply that Swift's runtime ran out of
/// stack working it out; the simulator's far bigger stack hid it. Measured on 17 Nov 2026 (Debug):
/// the crashing Settings needed 829 KB, while Profile (569 KB, the deepest screen that works on the
/// phone) opens fine. A screen that grows past `limitBytes` is heading for the same crash: split its
/// sections into their own `View` structs, as `SettingsView` now does.
struct ScreenStackDepthTests {
    /// Between the deepest screen known to work on the phone and the one that crashed.
    private static let limitBytes = 700 * 1024

    @Test(arguments: Screen.allCases)
    func screenStaysWellInsideThePhonesStack(_ screen: Screen) {
        let bytes = StackProbe.peakBytes { screen.build() }
        #expect(bytes > 0 && bytes < Self.limitBytes, "\(screen.rawValue) needs \(bytes / 1024) KB of stack")
    }

    /// Prints how much stack one screen needs the first time it's built ("RP-STACK" line in the test
    /// log). Swift remembers a view type once it has worked it out, so for an exact first-open figure
    /// measure one screen per test run: pass its name in `TEST_RUNNER_RP_SCREEN` ("settings" for Settings).
    @Test func reportStackForOneScreen() {
        guard let name = ProcessInfo.processInfo.environment["RP_SCREEN"] else { return }
        let bytes: Int
        if name == "settings" {
            bytes = StackProbe.peakBytes { _ = SettingsView().body }
        } else if let screen = Screen(rawValue: name) {
            bytes = StackProbe.peakBytes { screen.build() }
        } else {
            return
        }
        print("RP-STACK \(name) \(bytes / 1024) KB")
    }

    enum Screen: String, CaseIterable, Sendable {
        case feed, rankings, rankingsWide, rowerCalendar, rowerCalendarWide, profile, profileWide, otherProfile, postSheet, reviewSheet, capture
        case coachRowers, coachWorkouts, coachBoats, coachBoatsWide, coachCalendar
        case signIn, chooseUsername, clubSearch, clubSearchLater
        case peopleFollowers, peopleFind, followRequests, post, postWide, checkSplits, editProfile
        case clubHub, createClub, editClub, manageClub, coachProfile
        case coachRower, coachRowerWide, squads, squadEdit, newSquad, newWorkout, workoutResults, editWorkout, notepad, scanMonitor
        case notebook, notebookWide, workoutResultsWide, notebookRower, pbHistory, newWorkoutOn
        case practice, newPractice, editPractice, register, attendanceTotals, availability
        case event, newEvent, editEvent, waterSession, newWaterSession, sessionBoat, savedBoat, rowerWaterSession
        case newAnnouncement, editAnnouncement, challenge, newChallenge, editChallenge
        case ergEvent, newErgEvent, editErgEvent, seasonWrapped
        case tabRail

        @MainActor func build() {
            let id = UUID()
            let day = Date()
            switch self {
            case .feed: _ = FeedView().body
            case .rankings: _ = RankingsView().body
            case .rankingsWide: Self.buildRankingsWide()
            case .rowerCalendar: _ = RowerCalendarView().body
            case .rowerCalendarWide:
                _ = AdaptiveSplit(kind: .rowerCalendar, listWidth: Tokens.Wide.listPaneWidth) { RowerCalendarView() }.body
            case .profile: _ = ProfileView().body
            case .profileWide: Self.buildProfileWide()
            case .otherProfile: _ = ProfileView(viewing: id).body
            case .postSheet: _ = PostSheetView().body
            case .reviewSheet:
                _ = ReviewSheetView(selfieJPEG: nil, isLiveCapture: true, initialMonitorPhotos: [], onPosted: {}).body
            case .capture: _ = CaptureView(onPosted: {}, onClose: {}).body
            case .coachRowers: _ = CoachRowersView().body
            case .coachWorkouts: _ = CoachWorkoutsView().body
            case .coachBoats: _ = CoachBoatsView().body
            case .coachBoatsWide: Self.buildCoachBoatsWide()
            case .coachCalendar: _ = CoachCalendarView().body
            case .signIn: _ = SignInView().body
            case .chooseUsername: _ = ChooseUsernameView(name: "Test", onDone: {}).body
            case .clubSearch: _ = ClubSearchView().body
            case .clubSearchLater: _ = ClubSearchView(mode: .joinLater).body
            case .peopleFollowers: _ = PeopleListView(kind: .followers(id)).body
            case .peopleFind: _ = PeopleListView(kind: .find).body
            case .followRequests: _ = FollowRequestsView().body
            case .post: _ = PostDetailView(sessionId: id).body
            case .postWide: _ = PostDetailView(sessionId: id).wideLayout.body
            case .checkSplits: _ = CheckSplitsView(sessionId: id).body
            case .editProfile: _ = EditProfileView(viewModel: SettingsViewModel()).body
            case .clubHub: _ = ClubHubView().body
            case .createClub: _ = ClubFormView(mode: .create).body
            case .editClub: _ = ClubFormView(mode: .edit).body
            case .manageClub: _ = ManageClubView().body
            case .coachProfile: _ = CoachProfileView().body
            case .coachRower: _ = CoachRowerView(userId: id).body
            case .coachRowerWide: Self.buildCoachRowerWide(id)
            case .squads: _ = SquadsView().body
            case .squadEdit: _ = SquadEditView(squadId: id).body
            case .newSquad: _ = SquadEditView(squadId: nil).body
            case .newWorkout: _ = NewWorkoutView().body
            case .workoutResults: _ = WorkoutResultsView(workoutId: id).body
            case .editWorkout: _ = NewWorkoutView(editing: id).body
            case .notepad: _ = NotepadView(workoutId: id).body
            case .scanMonitor: _ = ScanMonitorView(workoutId: id, rowerId: id).body
            case .notebook: _ = NotebookView().body
            case .notebookWide: _ = NotebookView().wideBody
            case .workoutResultsWide: _ = WorkoutResultsView(workoutId: id).resultsWithNotepad
            case .notebookRower: _ = NotebookRowerView(rowerId: id).body
            case .pbHistory:
                if let test = StandardTest.all.first { _ = PBHistoryView(test: test, userId: id).body }
            case .newWorkoutOn: _ = NewWorkoutView(date: day).body
            case .practice: _ = RowerPracticeView(practiceId: id).body
            case .newPractice: _ = PracticeEditorView(practiceId: nil, day: day).body
            case .editPractice: _ = PracticeEditorView(practiceId: id, day: nil).body
            case .register: _ = RegisterView(practiceId: id).body
            case .attendanceTotals: _ = AttendanceTotalsView().body
            case .availability: _ = AvailabilityView().body
            case .event: _ = EventView(eventId: id).body
            case .newEvent: _ = EventEditorView(eventId: nil, kind: .race, day: day).body
            case .editEvent: _ = EventEditorView(eventId: id).body
            case .waterSession: _ = WaterSessionView(sessionId: id).body
            case .newWaterSession: _ = WaterSessionView(sessionId: nil, seed: WaterSessionSeed(day: day)).body
            case .sessionBoat: _ = CrewBoatView(mode: .session(id, boat: nil)).body
            case .savedBoat: _ = CrewBoatView(mode: .saved(id)).body
            case .rowerWaterSession: _ = RowerWaterSessionView(sessionId: id).body
            case .newAnnouncement: _ = AnnouncementEditorView(announcementId: nil).body
            case .editAnnouncement: _ = AnnouncementEditorView(announcementId: id).body
            case .challenge: _ = ChallengeDetailView(challengeId: id).body
            case .newChallenge: _ = ChallengeEditorView(challengeId: nil).body
            case .editChallenge: _ = ChallengeEditorView(challengeId: id).body
            case .ergEvent: _ = ErgEventDetailView(eventId: id).body
            case .newErgEvent: _ = ErgEventEditorView(eventId: nil).body
            case .editErgEvent: _ = ErgEventEditorView(eventId: id).body
            case .seasonWrapped: _ = WrappedView(termId: nil).body
            case .tabRail:
                // The wide tab bar, stood upright in the right-hand strip (user 2026-12-12).
                let items: [FloatingTabBar<Int>.Item] = [
                    .init(tab: 0, label: "Rowers", icon: .people), .init(tab: 1, label: "Workouts", icon: .stopwatch),
                    .init(tab: 2, label: "Boats", icon: .boat), .init(tab: 3, label: "Calendar", icon: .calendar)
                ]
                _ = FloatingTabRail(items: items, selection: .constant(0), onReselect: { _ in }, showsLog: true,
                                    logLabel: "Log workout", onTapLog: {}).body
            }
        }

        /// The wide Rankings screens: Test results (tiles, board column and table) and Volume's two panes.
        @MainActor private static func buildRankingsWide() {
            let viewModel = TestsViewModel()
            _ = TestsWideView(viewModel: viewModel, selectedKey: .constant(nil), onAddTest: {}, deleteAction: { _ in nil }).body
            if let tile = viewModel.tiles.first {
                _ = TestsWideBoardColumn(viewModel: viewModel, tile: tile, onDelete: nil, onDeleted: {}).body
                _ = TestLeaderboardTable(test: tile.test).body
            }
            _ = MetresLeaderboardView(mode: .constant(.volume)).wideBody
        }

        /// The wide Profile for your own profile (every pill option) and another rower's.
        @MainActor private static func buildProfileWide() {
            for isOther in [false, true] {
                let viewModel = ProfileViewModel()
                for tab in ProfileWideTab.allCases {
                    _ = ProfileWideContent(viewModel: viewModel, isOtherRower: isOther, tab: .constant(tab),
                                           onOpenTest: { _ in }, onShowAllPBs: {}, onExplain: { _ in }, onDelete: { _ in }).body
                    _ = ProfileWideRightColumn(viewModel: viewModel, isOtherRower: isOther, tab: .constant(tab),
                                               onOpenTest: { _ in }, onShowAllPBs: {}, onExplain: { _ in }, onDelete: { _ in }).body
                }
                _ = ProfileWideLeftColumn(viewModel: viewModel, isOtherRower: isOther).body
            }
            _ = ProfileWideRecentPosts(viewModel: ProfileViewModel(), onDelete: { _ in }).body
        }

        /// The wide Boats screen with a boat chosen and loaded, so the band, the boat's page and Not
        /// seated are all built, not just their empty states.
        @MainActor private static func buildCoachBoatsWide() {
            let workspace = BoatsWorkspace()
            workspace.loader = { _ in true }
            let key = BoatKey.session(session: UUID(), boat: UUID())
            let rower = ClubMember(id: UUID(), displayName: "Test Rower", side: .stroke)
            workspace.prepare(key).seed(members: [rower], predictions: [rower.id: 420], cant: [:], otherBoats: [:])
            workspace.selected = key
            let view = CoachBoatsWideView(viewModel: CoachBoatsViewModel(), workspace: workspace)
            _ = view.body
            _ = BoatBand(viewModel: CoachBoatsViewModel(), workspace: workspace).body
            _ = BoatDetailColumn(viewModel: CoachBoatsViewModel(), workspace: workspace, onChoose: { _ in }).body
            _ = UnseatedColumn(workspace: workspace).body
        }

        /// The wide page with a full rower behind it, so every card is built, not an empty page.
        @MainActor private static func buildCoachRowerWide(_ id: UUID) {
            let rower = CoachRower(
                id: id, displayName: "Test Rower", avatarPath: nil, category: .novice, gender: nil,
                isPrivate: false, isCoach: false, squadNames: ["Novices"], squadIds: [],
                weekMetres: 22_000, weekSessions: 3, weeklyTargetM: 45_000, daysSinceSession: 1,
                twoKBestMs: 440_000, prediction: nil,
                flags: [.noRecentSession(days: 11), .elevatedEffort(percentAbove: 20)], shortfallM: 5_000)
            let tests = (0..<5).map { index in
                CoachingService.TestLine(key: "t\(index)", label: "Test \(index)", setAt: Date(), distanceM: 2000,
                                         timeMs: 440_000, splitMs: 110_000, isDurationBased: false, isBest: index == 0)
            }
            let posts = (0..<6).map { _ in CoachingService.PostTile(sessionId: UUID(), photoURL: nil) }
            let detail = CoachingService.RowerDetail(
                rower: rower, age: 19, weightKg: 75, weeklyMetres: Array(repeating: 20_000, count: 8),
                weekStarts: Array(repeating: Date(), count: 8), zoneMix: [],
                weeklyEffort: Array(repeating: 6.5, count: 8), monthEffort: 6.5, recentEffort: 7,
                tests: tests, posts: posts)
            let viewModel = CoachRowerViewModel(userId: id)
            viewModel.detail = detail
            viewModel.marks = [.present, .late, .absent, .excused]
            _ = CoachRowerView(viewModel: viewModel).wideLayout(detail).body
        }
    }
}
