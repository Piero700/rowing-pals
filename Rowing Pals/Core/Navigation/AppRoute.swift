//
//  AppRoute.swift
//  Rowing Pals
//

import Foundation

/// Which list of people a `.people` route shows.
enum PeopleListKind: Hashable {
    case followers(UUID)
    case following(UUID)
    /// The Find rowers directory search.
    case find
}

/// Where a tap wants to go, described as plain data. Features raise a route
/// through the `navigate` environment action; `App/` is the only layer that
/// knows which screen each route becomes. This is how a post can open a
/// rower's profile without `Features/Feed` importing `Features/Profile`
/// (CLAUDE.md: no feature imports another feature).
enum AppRoute: Hashable, Identifiable {
    case profile(UUID)
    case people(PeopleListKind)
    case followRequests
    /// One workout's detail screen.
    case post(UUID)
    /// Edit post (decision 119): your own post on Review, saved with "Save post". Opens over the
    /// post, not pushed, so leaving with unsaved changes can ask first.
    case editPost(UUID)
    /// Check your splits on a post someone else made for you, rowing in turns (decision 112).
    case checkSplits(sessionId: UUID)
    /// Opens Log (capture) — handled by `RootView`, which owns that modal.
    case log
    /// Log for one of today's workouts, from its Feed card: Log offers that workout only
    /// (decision 57).
    case logWorkout(UUID)
    /// Pick a club after onboarding without one (decision 24).
    case findClub
    /// "Your crew": your club, pending request, invitations and club options (v3 §12).
    case clubHub
    /// Create a club (you become its owner), or edit yours.
    case createClub
    case editClub
    /// Requests, invites, members, roles and ownership — admins and up (decision 25).
    case manageClub
    /// The coach's own page, from their picture on a coach tab (decision 67).
    case coachProfile
    /// Settings, as a sheet; Edit profile on its own (both from the coach's Profile).
    case settings
    case editProfile
    /// One rower, as their coach sees them.
    case coachRower(UUID)
    /// The club's squads; and one squad to edit, or a new one (nil).
    case squads
    case squadEdit(UUID?)
    /// Set a workout; one workout's results (decision 39).
    case newWorkout
    case workoutResults(UUID)
    /// Changing a workout already set (user, 2026-11-05).
    case editWorkout(UUID)
    /// A set workout's notepad: scores, text, tables and notes, for the club's coaches (decision 96).
    case notepad(UUID)
    /// Scanning one rower's monitor into a workout's notepad: the workout, then the rower (NP2).
    case scanMonitor(UUID, UUID)
    /// The coach's Notebook: a page per past workout's notepad (NP4).
    case notebook
    /// One rower's line across the Notebook (NP4).
    case notebookRower(UUID)
    /// A rower's results at one test (a coach opening a test row).
    case pbHistory(StandardTest, UUID)
    /// Set a workout for a given day, from the Calendar's Add (decision 68).
    case newWorkoutOn(Date)
    /// One practice for the rower it's set for; a new practice on a day; one to edit; its register
    /// (decisions 39, 68).
    case practice(UUID)
    case newPractice(Date)
    /// A new weights or mixed session on a day (decision 116).
    case newPlannedPractice(PracticeKind, Date)
    case editPractice(UUID)
    case register(UUID)
    /// Attendance totals, from the coach's Profile; Who's available, from the Calendar.
    case attendanceTotals
    case availability
    /// A race or event; a new one of a kind on a day; one to edit (decision 68).
    case event(UUID)
    case newEvent(EventKind, Date)
    case editEvent(UUID)
    /// A water session: one to edit, or a new one (decision 67). Its boats: one to crew in a
    /// session (nil for a new boat), and a saved boat (nil for a new one; decision 70).
    case waterSession(UUID)
    case newWaterSession(WaterSessionSeed)
    case sessionBoat(session: UUID, boat: UUID?)
    case savedBoat(UUID?)
    /// A water session from the rower's Calendar, read-only (decision 79).
    case rowerWaterSession(UUID)
    /// A new announcement; one to edit or delete (decision 75).
    case newAnnouncement
    case editAnnouncement(UUID)
    /// A challenge; a new one; one to edit (decision 91).
    case challenge(UUID)
    case newChallenge
    case editChallenge(UUID)
    /// An erg event and its board; a new one; one to edit (decision 91).
    case ergEvent(UUID)
    case newErgEvent
    case editErgEvent(UUID)
    /// Season Wrapped, opened on a club term or (nil) the term going on now (decision 92).
    case seasonWrapped(UUID?)
    /// The WhatsApp picture (decision 110): the week, from the coach's Calendar, or one workout, from
    /// its page. Shown as a sheet over whatever raised it, never pushed.
    case shareWeek
    case shareWorkout(UUID)

    var id: Self { self }

    /// Whether this route opens as a sheet (the share picture) rather than a screen.
    var isShareSheet: Bool {
        switch self {
        case .shareWeek, .shareWorkout: true
        default: false
        }
    }
}
