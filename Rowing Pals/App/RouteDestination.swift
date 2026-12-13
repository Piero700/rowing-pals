//
//  RouteDestination.swift
//  Rowing Pals
//

import SwiftUI

/// The screen an `AppRoute` becomes. `App/` is the one layer allowed to know every feature, so
/// this is where routes turn into screens: `RouteHost` pushes it over the tabs, and a wide
/// two-pane screen shows it beside its list (decision 118).
struct RouteDestination: View {
    let route: AppRoute

    @Environment(\.openBoatDraft) private var openBoat
    @Environment(\.sharedBoatRoute) private var sharedBoatRoute
    @Environment(\.closeRoute) private var closeRoute

    @ViewBuilder
    var body: some View {
        switch route {
        case .profile(let userId):
            ProfileView(viewing: userId)
        case .people(let kind):
            PeopleListView(kind: kind)
        case .followRequests:
            FollowRequestsView()
        case .log, .logWorkout:
            EmptyView()
        case .findClub:
            ClubSearchView(mode: .joinLater)
        case .clubHub:
            ClubHubView()
        case .createClub:
            ClubFormView(mode: .create)
        case .editClub:
            ClubFormView(mode: .edit)
        case .manageClub:
            ManageClubView()
        case .coachProfile:
            CoachProfileView()
        case .settings:
            // Shown as a sheet by `navigate`; never pushed.
            EmptyView()
        case .shareWeek, .shareWorkout:
            // Shown as a sheet by `navigate`, or by the root shells; never pushed.
            ShareRouteSheet(route: route)
        case .editProfile:
            EditProfileHost()
        case .coachRower(let userId):
            CoachRowerView(userId: userId)
        case .squads:
            SquadsView()
        case .squadEdit(let squadId):
            SquadEditView(squadId: squadId)
        case .newWorkout:
            NewWorkoutView()
        case .workoutResults(let workoutId):
            WorkoutResultsView(workoutId: workoutId)
        case .editWorkout(let workoutId):
            NewWorkoutView(editing: workoutId)
        case .notepad(let workoutId):
            NotepadView(workoutId: workoutId)
        case .scanMonitor(let workoutId, let rowerId):
            ScanMonitorView(workoutId: workoutId, rowerId: rowerId)
        case .notebook:
            NotebookView()
        case .notebookRower(let rowerId):
            NotebookRowerView(rowerId: rowerId)
        case .newWorkoutOn(let day):
            NewWorkoutView(date: day)
        case .practice(let practiceId):
            RowerPracticeView(practiceId: practiceId)
        case .newPractice(let day):
            PracticeEditorView(practiceId: nil, day: day)
        case .newPlannedPractice(let kind, let day):
            PracticeEditorView(practiceId: nil, day: day, kind: kind)
        case .editPractice(let practiceId):
            PracticeEditorView(practiceId: practiceId, day: nil)
        case .register(let practiceId):
            RegisterView(practiceId: practiceId)
        case .attendanceTotals:
            AttendanceTotalsView()
        case .availability:
            AvailabilityView()
        case .event(let eventId):
            EventView(eventId: eventId)
        case .newEvent(let kind, let day):
            EventEditorView(eventId: nil, kind: kind, day: day)
        case .editEvent(let eventId):
            EventEditorView(eventId: eventId)
        case .waterSession(let sessionId):
            WaterSessionView(sessionId: sessionId)
        case .newWaterSession(let seed):
            WaterSessionView(sessionId: nil, seed: seed)
        case .sessionBoat(let sessionId, let boatId):
            boatPage(.session(sessionId, boat: boatId))
        case .savedBoat(let id):
            boatPage(.saved(id))
        case .rowerWaterSession(let sessionId):
            RowerWaterSessionView(sessionId: sessionId)
        case .newAnnouncement:
            AnnouncementEditorView(announcementId: nil)
        case .editAnnouncement(let id):
            AnnouncementEditorView(announcementId: id)
        case .challenge(let id):
            ChallengeDetailView(challengeId: id)
        case .newChallenge:
            ChallengeEditorView(challengeId: nil)
        case .editChallenge(let id):
            ChallengeEditorView(challengeId: id)
        case .ergEvent(let id):
            ErgEventDetailView(eventId: id)
        case .newErgEvent:
            ErgEventEditorView(eventId: nil)
        case .editErgEvent(let id):
            ErgEventEditorView(eventId: id)
        case .seasonWrapped(let termId):
            WrappedView(termId: termId)
        case .pbHistory(let test, let userId):
            PBHistoryView(test: test, userId: userId)
                .toolbar(.hidden, for: .navigationBar)
        case .post(let sessionId):
            PostDetailView(sessionId: sessionId)
                .toolbar(.hidden, for: .navigationBar)
        case .checkSplits(let sessionId):
            CheckSplitsView(sessionId: sessionId)
        case .editPost(let sessionId):
            // Normally shown over the area by `RouteHost`; as an area of its own it closes the area.
            ReviewSheetView(editingSessionId: sessionId) { closeRoute() }
        }
    }

    /// A boat's page: the coach's open boat when this is the Boats tab's boat (so its edits survive
    /// a fold), otherwise a page of its own.
    private func boatPage(_ mode: CrewBoatViewModel.Mode) -> CrewBoatView {
        if let openBoat, sharedBoatRoute == route, let model = openBoat.model(for: route) {
            return CrewBoatView(viewModel: model)
        }
        return CrewBoatView(mode: mode)
    }
}
