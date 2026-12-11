//
//  BoatsWorkspaceTests.swift
//  Rowing PalsTests
//

import Foundation
import Testing
@testable import Rowing_Pals

/// The Boats tab's shared editor model (decision 118): drafts of several boats, moves between boats
/// of one water session, one Save for every changed boat, "Save changes?" before leaving, and the
/// recovery from a save that failed part-way.
@MainActor
struct BoatsWorkspaceTests {
    private let sessionOne = UUID()
    private let sessionTwo = UUID()

    /// A fake server: who sits in which boat, refusing a rower still in another boat of the session
    /// as `save_session_boat` does, and its saved boats: keep-saved on writes the crew into the linked
    /// saved boat (creating one when there's no link), off unlinks. Failures to order.
    @MainActor
    final class Server {
        var crews: [BoatKey: [Int: UUID]] = [:]
        var links: [BoatKey: UUID] = [:]
        var savedCrews: [UUID: Set<UUID>] = [:]
        var writes = 0
        var failAll = false
        var failSavedBoatWrites = false
        var fails: (BoatKey, BoatService.BoatDraft, Bool) -> Bool = { _, _, _ in false }
        struct Refused: Error {}

        func write(_ key: BoatKey, _ draft: BoatService.BoatDraft, keepSaved: Bool) throws {
            if failAll || fails(key, draft, keepSaved) { throw Refused() }
            let people = Set(draft.seats.map(\.userId))
            for (other, crew) in crews where other != key && other.sessionId == key.sessionId && other.sessionId != nil {
                if !people.isDisjoint(with: crew.values) { throw Refused() }
            }
            crews[key] = Dictionary(draft.seats.map { ($0.seat, $0.userId) }, uniquingKeysWith: { first, _ in first })
            if keepSaved {
                let id = links[key] ?? UUID()
                links[key] = id
                savedCrews[id] = people
            } else {
                links[key] = nil
            }
            writes += 1
        }

        func linked(_ key: BoatKey) -> BoatsWorkspace.LinkedSavedBoat? {
            guard let id = links[key] else { return nil }
            let seats = (savedCrews[id] ?? []).enumerated().map { BoatSeat(seat: $0.offset + 1, userId: $0.element) }
            return .init(id: id, draft: .init(name: "Saved", setup: BoatSetup(type: .four, rigging: .stroke, sides: nil), seats: seats))
        }

        func putBack(_ saved: BoatsWorkspace.LinkedSavedBoat) throws {
            if failAll || failSavedBoatWrites { throw Refused() }
            savedCrews[saved.id] = Set(saved.draft.seats.map(\.userId))
        }

        func people(_ key: BoatKey) -> Set<UUID> { Set((crews[key] ?? [:]).values) }
    }

    private func person(_ name: String) -> ClubMember { ClubMember(id: UUID(), displayName: name) }

    /// A workspace that never touches the network; the loads `prepare` starts do nothing.
    private func workspace(_ server: Server? = nil) -> BoatsWorkspace {
        let workspace = BoatsWorkspace()
        workspace.loader = { _ in true }
        workspace.linkedSavedBoat = { server?.linked($0) }
        workspace.restoreSavedBoat = { try server?.putBack($0) }
        return workspace
    }

    /// From now on a reload reads the boat back from `server`, as the real load does.
    private func reloadFromServer(_ workspace: BoatsWorkspace, _ server: Server, members: [ClubMember]) {
        workspace.loader = { [weak workspace] editor in
            guard let workspace, let key = workspace.editors.first(where: { $0.value === editor })?.key else { return false }
            var others: [UUID: String] = [:]
            for (other, crew) in server.crews where other != key && other.sessionId == key.sessionId && other.sessionId != nil {
                for person in crew.values { others[person] = workspace.editors[other]?.name ?? "" }
            }
            editor.keepSaved = server.links[key] != nil
            editor.seed(members: members, predictions: [:], cant: [:], otherBoats: others, seats: server.crews[key] ?? [:])
            return true
        }
    }

    /// An editor in `workspace`, loaded with `seats` and clean; with a server, it saves there.
    @discardableResult
    private func editor(_ workspace: BoatsWorkspace, _ key: BoatKey, name: String, members: [ClubMember],
                        seats: [Int: UUID] = [:], cant: [UUID: String?] = [:],
                        otherBoats: [UUID: String] = [:], server: Server? = nil, keepSaved: Bool = false) -> CrewBoatViewModel {
        let editor = workspace.prepare(key)
        editor.name = name
        editor.keepSaved = keepSaved
        editor.seed(members: members, predictions: [:], cant: cant, otherBoats: otherBoats, seats: seats)
        if let server {
            server.crews[key] = seats
            if keepSaved {
                let id = UUID()
                server.links[key] = id
                server.savedCrews[id] = Set(seats.values)
            }
            editor.saver = { draft, keep in try server.write(key, draft, keepSaved: keep) }
        }
        return editor
    }

    /// Two boats of one session, Ann in M1 and Ben in M2, on `server`.
    private func twoBoats(_ server: Server, linkFirst: Bool = false) -> (w: BoatsWorkspace, a: BoatKey, b: BoatKey, p: ClubMember, q: ClubMember,
                                                first: CrewBoatViewModel, second: CrewBoatViewModel) {
        let (p, q) = (person("Ann Able"), person("Ben Best"))
        let w = workspace(server)
        let a = BoatKey.session(session: sessionOne, boat: UUID())
        let b = BoatKey.session(session: sessionOne, boat: UUID())
        let first = editor(w, a, name: "M1 four", members: [p, q], seats: [1: p.id], otherBoats: [q.id: "M2 four"],
                           server: server, keepSaved: linkFirst)
        let second = editor(w, b, name: "M2 four", members: [p, q], seats: [1: q.id], otherBoats: [p.id: "M1 four"], server: server)
        reloadFromServer(w, server, members: [p, q])
        return (w, a, b, p, q, first, second)
    }

    // MARK: Moves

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

    @Test func aBoatThatHasNotLoadedRefusesMoves() {
        let w = workspace()
        let p = person("Ann Able")
        let a = BoatKey.session(session: sessionOne, boat: UUID())
        let boat = w.prepare(a)
        #expect(!w.move(p.id, from: nil, to: a, seat: 1))
        #expect(boat.seats.isEmpty && w.dirtyKeys.isEmpty)
    }

    // MARK: Choosing a boat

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
        boat.saver = { _, _ in stored += 1 }
        #expect(w.select(a) == .switched)
        #expect(w.move(p.id, from: nil, to: a, seat: 1))
        // Cancel: stays put with the draft.
        #expect(w.select(b) == .needsConfirm)
        #expect(w.pendingSelection == b)
        w.cancelPending()
        #expect(w.pendingSelection == nil && w.selected == a && w.dirtyKeys == [a])
        // Save: stores the draft, then shows the boat chosen.
        #expect(w.select(b) == .needsConfirm)
        #expect(await w.saveAndContinue().succeeded)
        #expect(stored == 1 && w.selected == b && w.dirtyKeys.isEmpty)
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
        #expect(after?.seats == [2: p.id])
        #expect(w.selected == a)
        #expect(w.dirtyKeys == [a])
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
        let firstKey = BoatKey.session(session: sessionOne, boat: first.id)
        #expect(w.fallbackSelection(today: [session], boats: boats, saved: [saved]) == firstKey)
        #expect(w.fallbackSelection(today: [], boats: boats, saved: [saved]) == .saved(saved.id))
        #expect(w.fallbackSelection(today: [], boats: [:], saved: []) == nil)
        // The selected boat was deleted: the selection falls back and its editor goes.
        let gone = BoatKey.session(session: sessionOne, boat: UUID())
        editor(w, gone, name: "Old four", members: [])
        w.selected = gone
        w.reconcile(today: [session], boats: boats, saved: [saved])
        #expect(w.selected == firstKey)
        #expect(w.editors[gone] == nil)
        // The selected boat and the rest of its session are prepared, not created from a view body.
        #expect(w.editor(for: firstKey) != nil)
        #expect(w.editor(for: .session(session: sessionOne, boat: second.id)) != nil)
        // A boat that still exists stays selected.
        w.selected = .saved(saved.id)
        w.reconcile(today: [session], boats: boats, saved: [saved])
        #expect(w.selected == .saved(saved.id))
        #expect(w.editor(for: .saved(saved.id)) != nil)
    }

    // MARK: Saving

    @Test func saveAllKeepsFailedDirty() async {
        struct Boom: Error {}
        let w = workspace()
        let p = person("Ann Able")
        let a = BoatKey.saved(UUID())
        let b = BoatKey.saved(UUID())
        let failing = editor(w, a, name: "Saved four", members: [p])
        let fine = editor(w, b, name: "Saved pair", members: [p])
        failing.saver = { _, _ in throw Boom() }
        var stored = 0
        fine.saver = { _, _ in stored += 1 }
        #expect(w.move(p.id, from: nil, to: a, seat: 1))
        #expect(w.move(p.id, from: nil, to: b, seat: 1))
        let report = await w.saveAll()
        #expect(Set(report.errors.keys) == [a])
        #expect(report.errors[a]?.isEmpty == false)
        #expect(w.dirtyKeys == [a])
        #expect(stored == 1)
        #expect(failing.seats == [1: p.id])
        // M2 was written, so the server changed: Undo is offered.
        #expect(w.partialSave?.errors.keys.contains(a) == true)
    }

    @Test func crossBoatSwapSavesWithoutClash() async {
        let server = Server()
        let t = twoBoats(server)
        #expect(t.w.move(t.p.id, from: t.a, to: t.b, seat: 1))
        let report = await t.w.saveAll()
        #expect(report.succeeded)
        #expect(server.people(t.a) == [t.q.id] && server.people(t.b) == [t.p.id])
        #expect(t.w.dirtyKeys.isEmpty && t.w.partialSave == nil)
    }

    @Test func anInvalidNameMeansNoWritesAtAll() async {
        let server = Server()
        let t = twoBoats(server)
        #expect(t.w.move(t.p.id, from: t.a, to: t.b, seat: 1))
        t.second.name = "  "
        let report = await t.w.saveAll()
        #expect(report.errors == [t.b: "Give the boat a name."])
        #expect(server.writes == 0)
        #expect(t.w.dirtyKeys == [t.a, t.b] && t.w.partialSave == nil)
    }

    @Test func firstStepFailureIsUndoneByDiscard() async {
        let server = Server()
        let t = twoBoats(server)
        // M1's first step (its crew without Ann) fails.
        server.fails = { key, draft, _ in key == t.a && draft.seats.isEmpty }
        #expect(t.w.move(t.p.id, from: t.a, to: t.b, seat: 1))
        let report = await t.w.saveAll()
        #expect(report.errors.keys.contains(t.a))
        // M2's first step went through, so Ben is in no boat on the server.
        #expect(server.people(t.a) == [t.p.id] && server.people(t.b).isEmpty)
        #expect(t.w.partialSave != nil)
        #expect(t.w.dirtyKeys == [t.a, t.b])
        // Undo changes: both rowers are back.
        #expect(await t.w.discardAll().succeeded)
        #expect(server.people(t.a) == [t.p.id] && server.people(t.b) == [t.q.id])
        #expect(t.w.partialSave == nil && t.w.dirtyKeys.isEmpty)
        #expect(t.first.seats == [1: t.p.id] && t.second.seats == [1: t.q.id])
    }

    @Test func secondStepFailureLeavesARowerOutUntilUndone() async {
        let server = Server()
        // M1 is linked to a saved boat, which the first step trims.
        let t = twoBoats(server, linkFirst: true)
        let linked = server.links[t.a]
        // M1's full save (with Ben) fails.
        server.fails = { key, draft, _ in key == t.a && draft.seats.contains { $0.userId == t.q.id } }
        #expect(t.w.move(t.p.id, from: t.a, to: t.b, seat: 1))
        let report = await t.w.saveAll()
        #expect(Set(report.errors.keys) == [t.a])
        #expect(server.people(t.a).isEmpty && server.people(t.b) == [t.p.id])
        #expect(server.savedCrews[linked ?? UUID()] == [])
        #expect(t.w.dirtyKeys == [t.a])
        #expect(t.w.partialSave?.savedBoats[t.a]?.id == linked)
        #expect(t.w.hasUnsavedChanges)
        // Undo changes: Ann back in M1, Ben back in M2, and the saved boat put back.
        #expect(await t.w.discardAll().succeeded)
        #expect(server.people(t.a) == [t.p.id] && server.people(t.b) == [t.q.id])
        #expect(server.links[t.a] == linked && server.savedCrews == [linked ?? UUID(): [t.p.id]])
        #expect(t.w.partialSave == nil && t.w.dirtyKeys.isEmpty)
    }

    @Test func unlinkingWhileAnotherBoatFailsIsUndoneWithoutADuplicate() async {
        let server = Server()
        let t = twoBoats(server, linkFirst: true)
        let linked = server.links[t.a]
        #expect(t.w.move(t.p.id, from: t.a, to: t.b, seat: 1))
        t.first.keepSaved = false
        // M2's full save (with Ann) fails.
        server.fails = { key, draft, _ in key == t.b && draft.seats.contains { $0.userId == t.p.id } }
        #expect(await !t.w.saveAll().succeeded)
        // The link didn't change while the crews moved.
        #expect(server.links[t.a] == linked)
        #expect(t.w.partialSave != nil)
        #expect(await t.w.discardAll().succeeded)
        #expect(server.people(t.a) == [t.p.id] && server.people(t.b) == [t.q.id])
        // Exactly the original saved boat, still linked, with its old crew.
        #expect(server.links[t.a] == linked && server.savedCrews == [linked ?? UUID(): [t.p.id]])
        #expect(t.first.keepSaved && t.w.dirtyKeys.isEmpty)
    }

    @Test func linkingWhileAnotherBoatFailsLeavesNoNewSavedBoat() async {
        let server = Server()
        let t = twoBoats(server)
        #expect(t.w.move(t.p.id, from: t.a, to: t.b, seat: 1))
        t.first.keepSaved = true
        server.fails = { key, draft, _ in key == t.b && draft.seats.contains { $0.userId == t.p.id } }
        #expect(await !t.w.saveAll().succeeded)
        #expect(server.savedCrews.isEmpty && server.links.isEmpty)
        #expect(await t.w.discardAll().succeeded)
        #expect(server.people(t.a) == [t.p.id] && server.people(t.b) == [t.q.id])
        #expect(server.savedCrews.isEmpty && server.links.isEmpty)
    }

    @Test func aKeepSavedFailureIsNotPartialAndTryAgainFinishes() async {
        let server = Server()
        let t = twoBoats(server)
        #expect(t.w.move(t.p.id, from: t.a, to: t.b, seat: 1))
        t.first.keepSaved = true
        // Only the keep-saved write of M1 fails.
        server.fails = { key, _, keep in key == t.a && keep }
        let report = await t.w.saveAll()
        #expect(Set(report.errors.keys) == [t.a])
        // The crews are complete; only the keep-saved change is outstanding.
        #expect(server.people(t.a) == [t.q.id] && server.people(t.b) == [t.p.id])
        #expect(t.w.partialSave == nil)
        #expect(t.w.dirtyKeys == [t.a])
        server.fails = { _, _, _ in false }
        #expect(await t.w.saveAll().succeeded)
        #expect(server.links[t.a] != nil && t.w.dirtyKeys.isEmpty)
    }

    @Test func unlinkingPutsTheSavedBoatBackAndTryAgainRetriesIt() async {
        let server = Server()
        let t = twoBoats(server, linkFirst: true)
        let linked = server.links[t.a] ?? UUID()
        let r = person("Cat Cole")
        #expect(t.w.move(r.id, from: nil, to: t.a, seat: 2))
        t.first.keepSaved = false
        server.failSavedBoatWrites = true
        let report = await t.w.saveAll()
        #expect(Set(report.errors.keys) == [t.a])
        // M1 saved and unlinked; its old saved boat still holds the new crew, owed a put-back.
        #expect(server.links[t.a] == nil && server.savedCrews[linked] == [t.p.id, r.id])
        #expect(t.w.partialSave == nil && t.w.dirtyKeys.isEmpty)
        #expect(t.w.savedBoatsToPutBack[t.a]?.id == linked && t.w.hasUnsavedChanges)
        // Try again with nothing dirty still retries the put-back.
        server.failSavedBoatWrites = false
        #expect(await t.w.saveAll().succeeded)
        #expect(server.savedCrews[linked] == [t.p.id])
        #expect(t.w.savedBoatsToPutBack.isEmpty && !t.w.hasUnsavedChanges)
    }

    @Test func undoReportsABoatDeletedSince() async {
        let server = Server()
        let t = twoBoats(server)
        server.fails = { key, draft, _ in key == t.a && draft.seats.contains { $0.userId == t.q.id } }
        #expect(t.w.move(t.p.id, from: t.a, to: t.b, seat: 1))
        #expect(await !t.w.saveAll().succeeded)
        // M2 was deleted elsewhere; the list reloads without it.
        let kept = SessionBoat(id: t.a.boatId, sessionId: sessionOne, name: "M1 four", boatType: .four, rigging: .stroke, seats: [])
        t.w.reconcile(today: [], boats: [sessionOne: [kept]], saved: [])
        #expect(t.w.editor(for: t.b) == nil)
        let undo = await t.w.discardAll()
        #expect(undo.errors[t.b] == "That boat was deleted, so it couldn’t be put back.")
    }

    @Test func tryAgainAfterAPartWayFailureFinishes() async {
        let server = Server()
        let t = twoBoats(server)
        server.fails = { key, draft, _ in key == t.a && draft.seats.contains { $0.userId == t.q.id } }
        #expect(t.w.move(t.p.id, from: t.a, to: t.b, seat: 1))
        #expect(await !t.w.saveAll().succeeded)
        server.fails = { _, _, _ in false }
        #expect(await t.w.saveAll().succeeded)
        #expect(server.people(t.a) == [t.q.id] && server.people(t.b) == [t.p.id])
        #expect(t.w.partialSave == nil && t.w.dirtyKeys.isEmpty)
    }

    @Test func aFailedRestoreStaysPartial() async {
        let server = Server()
        let t = twoBoats(server)
        server.fails = { key, draft, _ in key == t.a && draft.seats.contains { $0.userId == t.q.id } }
        #expect(t.w.move(t.p.id, from: t.a, to: t.b, seat: 1))
        #expect(await !t.w.saveAll().succeeded)
        server.failAll = true
        let undo = await t.w.discardAll()
        #expect(!undo.succeeded && !undo.errors.isEmpty)
        #expect(t.w.partialSave != nil)
        #expect(t.w.dirtyKeys == [t.a])
        #expect(t.first.seats == [1: t.q.id])
        // Once the server answers again, Undo works.
        server.failAll = false
        #expect(await t.w.discardAll().succeeded)
        #expect(server.people(t.a) == [t.p.id] && server.people(t.b) == [t.q.id])
        #expect(t.w.partialSave == nil)
    }

    @Test func aSecondSaveWhileOneRunsIsRefused() async {
        let w = workspace()
        let p = person("Ann Able")
        let a = BoatKey.saved(UUID())
        let b = BoatKey.saved(UUID())
        let boat = editor(w, a, name: "Saved four", members: [p])
        editor(w, b, name: "Saved pair", members: [p])
        #expect(w.select(a) == .switched)
        var nested: BoatsWorkspace.SaveReport?
        var nestedDiscard: BoatsWorkspace.SaveReport?
        var moved = true
        var chose: BoatsWorkspace.SelectOutcome?
        boat.saver = { _, _ in
            nested = await w.saveAll()
            nestedDiscard = await w.discardAll()
            moved = w.move(p.id, from: nil, to: b, seat: 1)
            chose = w.select(b)
        }
        #expect(w.move(p.id, from: nil, to: a, seat: 1))
        #expect(await w.saveAll().succeeded)
        #expect(nested?.busy == true && nestedDiscard?.busy == true)
        #expect(!moved && chose == .busy)
        #expect(!w.isSaving && w.selected == a)
    }

    // MARK: Discarding and loading

    @Test func discardClearsDirty() async {
        let server = Server()
        let t = twoBoats(server)
        #expect(t.w.move(t.p.id, from: t.a, to: t.b, seat: 1))
        #expect(t.w.dirtyKeys == [t.a, t.b])
        #expect(await t.w.discardAll().succeeded)
        #expect(t.w.dirtyKeys.isEmpty)
        #expect(t.first.seats == [1: t.p.id] && t.second.seats == [1: t.q.id])
        #expect(t.w.editor(for: t.a) === t.first)
        #expect(server.writes == 0)
    }

    @Test func discardWithAFailingReloadKeepsTheDraft() async {
        let w = workspace()
        let p = person("Ann Able")
        let a = BoatKey.saved(UUID())
        let b = BoatKey.saved(UUID())
        let boat = editor(w, a, name: "Saved four", members: [p])
        #expect(w.select(a) == .switched)
        #expect(w.move(p.id, from: nil, to: a, seat: 1))
        w.loader = { _ in false }
        #expect(w.select(b) == .needsConfirm)
        let report = await w.discardAndContinue()
        #expect(Set(report.errors.keys) == [a])
        #expect(w.selected == a)
        #expect(w.dirtyKeys == [a] && boat.seats == [1: p.id])
    }

    @Test func loadingDoesNotDirty() {
        let (p, away) = (person("Ann Able"), person("Ben Away"))
        let boat = CrewBoatViewModel(mode: .session(sessionOne, boat: UUID()))
        boat.name = "Typed"
        #expect(boat.isDirty)
        var fetched = CrewBoatViewModel.Fetched(members: [p, away])
        fetched.availability = (available: [p.id], cant: [away.id: "Away"])
        fetched.boat = (name: "M1 four", setup: BoatSetup(type: .coxedFour, rigging: .bow, sides: nil),
                        seats: [BoatSeat(seat: 2, userId: p.id)], colour: "#FF0000", keepSaved: false)
        boat.apply(fetched)
        #expect(!boat.isDirty && boat.isReady)
        #expect(boat.name == "M1 four" && boat.type == .coxedFour && boat.seats == [2: p.id])
        #expect(boat.stored == boat.current)
        #expect(!boat.canDrop(away.id))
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
}
