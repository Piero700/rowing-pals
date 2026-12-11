//
//  BoatsWorkspaceTests.swift
//  Rowing PalsTests
//

import Foundation
import Testing
@testable import Rowing_Pals

/// The Boats tab's shared editor model (decision 118): drafts of several boats, moves between boats
/// of one water session, one Save for every changed boat, and "Save changes?" before leaving.
@MainActor
struct BoatsWorkspaceTests {
    private let sessionOne = UUID()
    private let sessionTwo = UUID()

    private func person(_ name: String) -> ClubMember { ClubMember(id: UUID(), displayName: name) }

    /// A workspace that never touches the network.
    private func workspace() -> BoatsWorkspace {
        let workspace = BoatsWorkspace()
        workspace.loader = { _ in }
        return workspace
    }

    /// An editor in `workspace`, loaded with `seats` and clean.
    @discardableResult
    private func editor(_ workspace: BoatsWorkspace, _ key: BoatKey, name: String, members: [ClubMember],
                        seats: [Int: UUID] = [:], cant: [UUID: String?] = [:],
                        otherBoats: [UUID: String] = [:]) -> CrewBoatViewModel {
        let editor = workspace.editor(for: key)
        editor.name = name
        editor.seed(members: members, predictions: [:], cant: cant, otherBoats: otherBoats, seats: seats)
        return editor
    }

    @Test func moveWithinBoat() {
        let w = workspace()
        let (p, q) = (person("Ann Able"), person("Ben Best"))
        let a = BoatKey.session(session: sessionOne, boat: UUID())
        let boat = editor(w, a, name: "M1 four", members: [p, q], seats: [1: p.id, 2: q.id])
        #expect(w.move(p.id, from: a, to: a, seat: 2))
        #expect(boat.seats[2] == p.id && boat.seats[1] == q.id)
        #expect(w.dirtyKeys == [a])
    }

    @Test func moveAcrossSameSessionUpdatesBothAndMarksBothDirty() {
        let w = workspace()
        let (p, q, r) = (person("Ann Able"), person("Ben Best"), person("Cat Cole"))
        let a = BoatKey.session(session: sessionOne, boat: UUID())
        let b = BoatKey.session(session: sessionOne, boat: UUID())
        let first = editor(w, a, name: "M1 four", members: [p, q, r], seats: [1: p.id, 2: r.id],
                           otherBoats: [q.id: "M2 four"])
        let second = editor(w, b, name: "M2 four", members: [p, q, r], seats: [1: q.id],
                            otherBoats: [p.id: "M1 four", r.id: "M1 four"])
        // Onto an occupied seat: the two swap boats.
        #expect(w.move(p.id, from: a, to: b, seat: 1))
        #expect(second.seats[1] == p.id)
        #expect(first.seats[1] == q.id)
        #expect(w.dirtyKeys == [a, b])
        // Each boat now sees the other's rowers as taken.
        #expect(!first.canDrop(p.id) && first.canDrop(q.id))
        #expect(!second.canDrop(q.id) && second.canDrop(p.id))
        // Onto an empty seat: the source seat empties.
        #expect(w.move(r.id, from: a, to: b, seat: 3))
        #expect(second.seats[3] == r.id && first.seats[2] == nil)
        // A seat drag names its boat; the workspace finds the rower in it.
        #expect(w.drop(CrewDragItem(source: .seat(boat: b.dragID, seat: 3)), on: a, seat: 4))
        #expect(first.seats[4] == r.id && second.seats[3] == nil)
    }

    @Test func moveSavedToSessionIsRefused() {
        let w = workspace()
        let (p, q) = (person("Ann Able"), person("Ben Best"))
        let saved = BoatKey.saved(UUID())
        let session = BoatKey.session(session: sessionOne, boat: UUID())
        let keep = editor(w, saved, name: "Saved four", members: [p, q], seats: [1: p.id])
        let crew = editor(w, session, name: "M1 four", members: [p, q], seats: [1: q.id])
        #expect(!w.move(p.id, from: saved, to: session, seat: 1))
        #expect(!w.move(q.id, from: session, to: saved, seat: 2))
        #expect(!w.drop(CrewDragItem(source: .seat(boat: saved.dragID, seat: 1)), on: session, seat: 2))
        #expect(keep.seats == [1: p.id] && crew.seats == [1: q.id])
        #expect(w.dirtyKeys.isEmpty)
    }

    @Test func moveAcrossDifferentSessionsIsRefused() {
        let w = workspace()
        let (p, q) = (person("Ann Able"), person("Ben Best"))
        let a = BoatKey.session(session: sessionOne, boat: UUID())
        let c = BoatKey.session(session: sessionTwo, boat: UUID())
        let first = editor(w, a, name: "M1 four", members: [p, q], seats: [1: p.id])
        let other = editor(w, c, name: "W1 four", members: [p, q], seats: [1: q.id])
        #expect(!w.move(p.id, from: a, to: c, seat: 1))
        #expect(!w.move(p.id, from: a, to: c, seat: 2))
        #expect(first.seats == [1: p.id] && other.seats == [1: q.id])
        #expect(w.dirtyKeys.isEmpty)
    }

    @Test func cantMakeItIsRefused() {
        let w = workspace()
        let (p, away) = (person("Ann Able"), person("Ben Away"))
        let a = BoatKey.session(session: sessionOne, boat: UUID())
        let b = BoatKey.session(session: sessionOne, boat: UUID())
        // Ben was seated in M2 before he said he can't make it.
        let first = editor(w, a, name: "M1 four", members: [p, away], seats: [1: p.id],
                           cant: [away.id: "Away"], otherBoats: [away.id: "M2 four"])
        let second = editor(w, b, name: "M2 four", members: [p, away], seats: [2: away.id],
                            cant: [away.id: "Away"], otherBoats: [p.id: "M1 four"])
        #expect(!w.move(away.id, from: nil, to: a, seat: 2))
        #expect(!w.move(away.id, from: b, to: a, seat: 2))
        // Nor is he swapped into another boat as the occupant of a seat.
        #expect(!w.move(p.id, from: a, to: b, seat: 2))
        #expect(first.seats == [1: p.id] && second.seats == [2: away.id])
        #expect(w.dirtyKeys.isEmpty)
    }

    @Test func selectWithDirtyNeedsConfirm() {
        let w = workspace()
        let p = person("Ann Able")
        let a = BoatKey.session(session: sessionOne, boat: UUID())
        let b = BoatKey.saved(UUID())
        editor(w, a, name: "M1 four", members: [p])
        #expect(w.select(a) == .switched)
        #expect(w.select(b) == .switched)
        #expect(w.selected == b)
        #expect(w.move(p.id, from: nil, to: a, seat: 1))
        #expect(w.select(a) == .needsConfirm)
        #expect(w.selected == b)
        // Choosing the boat already shown never asks.
        #expect(w.select(b) == .switched)
    }

    @Test func pendingSelectionFollowsTheChoice() async {
        let w = workspace()
        let p = person("Ann Able")
        let a = BoatKey.saved(UUID())
        let b = BoatKey.saved(UUID())
        let boat = editor(w, a, name: "Saved four", members: [p])
        var stored = 0
        boat.saver = { _ in stored += 1 }
        #expect(w.select(a) == .switched)
        #expect(w.move(p.id, from: nil, to: a, seat: 1))
        // Cancel: stays put with the draft.
        #expect(w.select(b) == .needsConfirm)
        #expect(w.pendingSelection == b)
        w.cancelPending()
        #expect(w.pendingSelection == nil && w.selected == a && w.dirtyKeys == [a])
        // Save: stores the draft, then shows the boat chosen.
        #expect(w.select(b) == .needsConfirm)
        #expect(await w.saveAndContinue().isEmpty)
        #expect(stored == 1 && w.selected == b && w.dirtyKeys.isEmpty)
    }

    @Test func discardClearsDirty() async {
        let w = workspace()
        let (p, q) = (person("Ann Able"), person("Ben Best"))
        let a = BoatKey.session(session: sessionOne, boat: UUID())
        let b = BoatKey.session(session: sessionOne, boat: UUID())
        let first = editor(w, a, name: "M1 four", members: [p, q], seats: [1: p.id], otherBoats: [q.id: "M2 four"])
        let second = editor(w, b, name: "M2 four", members: [p, q], seats: [1: q.id], otherBoats: [p.id: "M1 four"])
        var reloaded: [String] = []
        // Stands in for the network: each boat comes back as stored.
        w.loader = { editor in
            reloaded.append(editor.name)
            if editor === first {
                editor.seed(members: [p, q], predictions: [:], cant: [:], otherBoats: [q.id: "M2 four"], seats: [1: p.id])
            } else {
                editor.seed(members: [p, q], predictions: [:], cant: [:], otherBoats: [p.id: "M1 four"], seats: [1: q.id])
            }
        }
        #expect(w.move(p.id, from: a, to: b, seat: 1))
        #expect(w.dirtyKeys == [a, b])
        await w.discardAll()
        #expect(w.dirtyKeys.isEmpty)
        #expect(Set(reloaded) == ["M1 four", "M2 four"])
        #expect(first.seats == [1: p.id] && second.seats == [1: q.id])
        #expect(w.editor(for: a) === first)
    }

    @Test func saveAllKeepsFailedDirty() async {
        struct Boom: Error {}
        let w = workspace()
        let p = person("Ann Able")
        let a = BoatKey.saved(UUID())
        let b = BoatKey.saved(UUID())
        let failing = editor(w, a, name: "Saved four", members: [p])
        let fine = editor(w, b, name: "Saved pair", members: [p])
        failing.saver = { _ in throw Boom() }
        var stored = 0
        fine.saver = { _ in stored += 1 }
        #expect(w.move(p.id, from: nil, to: a, seat: 1))
        #expect(w.move(p.id, from: nil, to: b, seat: 1))
        let errors = await w.saveAll()
        #expect(Set(errors.keys) == [a])
        #expect(errors[a]?.isEmpty == false)
        #expect(w.dirtyKeys == [a])
        #expect(stored == 1)
        #expect(failing.seats == [1: p.id])
    }

    /// The server refuses a rower who is still in another boat of the session, so a swap between
    /// two boats first stores each boat without its leavers, then stores the drafts.
    @Test func crossBoatSwapSavesWithoutClash() async {
        let w = workspace()
        let (p, q) = (person("Ann Able"), person("Ben Best"))
        let a = BoatKey.session(session: sessionOne, boat: UUID())
        let b = BoatKey.session(session: sessionOne, boat: UUID())
        let first = editor(w, a, name: "M1 four", members: [p, q], seats: [1: p.id], otherBoats: [q.id: "M2 four"])
        let second = editor(w, b, name: "M2 four", members: [p, q], seats: [1: q.id], otherBoats: [p.id: "M1 four"])
        struct Clash: Error {}
        // A fake server holding who sits in which boat, refusing anyone already in the other.
        var server: [String: Set<UUID>] = ["a": [p.id], "b": [q.id]]
        func store(_ boat: String, _ draft: BoatService.BoatDraft) throws {
            let people = Set(draft.seats.map(\.userId))
            for (other, crew) in server where other != boat && !crew.isDisjoint(with: people) { throw Clash() }
            server[boat] = people
        }
        first.saver = { try store("a", $0) }
        second.saver = { try store("b", $0) }
        #expect(w.move(p.id, from: a, to: b, seat: 1))
        let errors = await w.saveAll()
        #expect(errors.isEmpty)
        #expect(server == ["a": [q.id], "b": [p.id]])
        #expect(w.dirtyKeys.isEmpty)
    }

    @Test func draftSurvivesLayoutChange() {
        let w = workspace()
        let p = person("Ann Able")
        let a = BoatKey.session(session: sessionOne, boat: UUID())
        var isWide = false
        let before = editor(w, a, name: "M1 four", members: [p])
        #expect(w.select(a) == .switched)
        #expect(w.move(p.id, from: nil, to: a, seat: 2))
        // The layout flips (fold / unfold); the Boats tab keeps the same workspace.
        isWide.toggle()
        #expect(isWide)
        let after = w.editor(for: a)
        #expect(after === before)
        #expect(after.seats == [2: p.id])
        #expect(w.selected == a)
        #expect(w.dirtyKeys == [a])
    }

    @Test func tileStatusCountsEmptySeats() {
        let list = CoachBoatsViewModel()
        let seats = (1...4).map { BoatSeat(seat: $0, userId: UUID()) }
        let full = SessionBoat(id: UUID(), sessionId: sessionOne, name: "M1 four", boatType: .four, rigging: .stroke, seats: seats)
        let two = SessionBoat(id: UUID(), sessionId: sessionOne, name: "M2 four", boatType: .four, rigging: .stroke,
                              seats: Array(seats.prefix(2)))
        let one = SessionBoat(id: UUID(), sessionId: sessionOne, name: "M3 four", boatType: .four, rigging: .stroke,
                              seats: Array(seats.prefix(3)))
        // No predictions loaded: no average to show.
        #expect(list.tileStatus(full) == "Full")
        #expect(list.tileStatus(two) == "2 seats empty")
        #expect(list.tileStatus(one) == "1 seat empty")
    }

    @Test func deletedSelectedBoatFallsBack() {
        let w = workspace()
        let session = WaterSession(id: sessionOne, clubId: UUID(), practiceId: nil, eventId: nil, title: "Water",
                                   startsAt: Date(), meetAt: nil, plan: nil, createdBy: nil)
        let second = SessionBoat(id: UUID(), sessionId: sessionOne, position: 1, name: "M2 four", boatType: .four,
                                 rigging: .stroke, seats: [])
        let first = SessionBoat(id: UUID(), sessionId: sessionOne, position: 0, name: "M1 four", boatType: .four,
                                rigging: .stroke, seats: [])
        let saved = SavedBoat(id: UUID(), name: "Saved four", boatType: .four, rigging: .stroke, seats: [])
        let boats = [sessionOne: [second, first]]
        #expect(w.fallbackSelection(today: [session], boats: boats, saved: [saved]) == .session(session: sessionOne, boat: first.id))
        #expect(w.fallbackSelection(today: [], boats: boats, saved: [saved]) == .saved(saved.id))
        #expect(w.fallbackSelection(today: [], boats: [:], saved: []) == nil)
        // The selected boat was deleted: the selection falls back and its editor goes.
        let gone = BoatKey.session(session: sessionOne, boat: UUID())
        editor(w, gone, name: "Old four", members: [])
        w.selected = gone
        w.reconcile(today: [session], boats: boats, saved: [saved])
        #expect(w.selected == .session(session: sessionOne, boat: first.id))
        #expect(w.editors[gone] == nil)
        // A boat that still exists stays selected.
        w.selected = .saved(saved.id)
        w.reconcile(today: [session], boats: boats, saved: [saved])
        #expect(w.selected == .saved(saved.id))
    }
}
