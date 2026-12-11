//
//  CoachBoatsWideTests.swift
//  Rowing PalsTests
//

import Foundation
import Testing
@testable import Rowing_Pals

/// The wide Boats screen's logic (decision 118): the Not seated column, the "Save changes?" wording,
/// and the save errors the screen shows after a Save or Discard.
@MainActor
struct CoachBoatsWideTests {
    private func person(_ name: String, side: RowingSide? = nil) -> ClubMember {
        ClubMember(id: UUID(), displayName: name, side: side)
    }

    @Test func notSeatedIsFastestFirstWithoutTheSeatedOrThoseElsewhere() {
        let (ann, ben, cat, dan, eve) = (person("Ann"), person("Ben"), person("Cat"), person("Dan"), person("Eve"))
        let editor = CrewBoatViewModel(mode: .session(UUID(), boat: UUID()))
        editor.seed(members: [ann, ben, cat, dan, eve], predictions: [ben.id: 420, cat.id: 400, dan.id: 410],
                    cant: [:], otherBoats: [dan.id: "M2 four"], seats: [1: ann.id])
        // Ann sits here, Dan is in M2; Cat (6:40) before Ben (7:00), Eve (no prediction) last.
        #expect(editor.notSeated.map(\.member) == [cat, ben, eve])
        #expect(editor.cantMakeIt.isEmpty)
    }

    @Test func withAnswersOnlyThoseGoingAreNotSeated() {
        let (ann, ben, cat) = (person("Ann", side: .stroke), person("Ben"), person("Cat"))
        let editor = CrewBoatViewModel(mode: .session(UUID(), boat: UUID()))
        editor.seed(members: [ann, ben, cat], predictions: [ann.id: 400], cant: [cat.id: "Exam"], otherBoats: [:],
                    available: [ann.id])
        // Ben hasn't answered, so he isn't offered.
        let row = editor.notSeated.first
        #expect(editor.notSeated.map(\.member) == [ann])
        #expect(row?.detail == "Novice · Stroke side")
        #expect(row?.answer == "Going")
        #expect(row?.time == "6:40")
        #expect(editor.cantMakeIt.map(\.member) == [cat])
        #expect(editor.cantMakeIt.first?.answer == "Can’t make it · “Exam”")
    }

    @Test func aSavedBoatOffersEveryoneWithoutAnAnswer() {
        let (ann, ben) = (person("Ann"), person("Ben"))
        let editor = CrewBoatViewModel(mode: .saved(UUID()))
        editor.seed(members: [ann, ben], predictions: [:], cant: [:], otherBoats: [:], seats: [2: ben.id])
        #expect(editor.notSeated.map(\.member) == [ann])
        #expect(editor.notSeated.first?.answer == nil)
        #expect(editor.notSeated.first?.time == nil)
    }

    @Test func saveChangesMessageCountsBoats() {
        #expect(SaveChangesAlert.message(changedBoats: 1) == "You’ve changed 1 boat and haven’t saved.")
        #expect(SaveChangesAlert.message(changedBoats: 3) == "You’ve changed 3 boats and haven’t saved.")
        // A save that is owed with no draft left still reads as one boat.
        #expect(SaveChangesAlert.message(changedBoats: 0) == "You’ve changed 1 boat and haven’t saved.")
    }

    @Test func theLastSaveErrorsStayUntilASaveWorks() async {
        struct Boom: Error {}
        let workspace = BoatsWorkspace()
        workspace.loader = { _ in true }
        let ann = person("Ann")
        let key = BoatKey.saved(UUID())
        let editor = workspace.prepare(key)
        editor.name = "Saved four"
        editor.seed(members: [ann], predictions: [:], cant: [:], otherBoats: [:])
        var fails = true
        editor.saver = { _, _ in if fails { throw Boom() } }
        #expect(workspace.move(ann.id, from: nil, to: key, seat: 1))
        _ = await workspace.saveAll()
        #expect(workspace.lastErrors.keys.contains(key))
        fails = false
        _ = await workspace.saveAll()
        #expect(workspace.lastErrors.isEmpty)
    }

    // MARK: Fix round 1

    @Test func thePhonePageEditsTheWorkspaceDraftWhenThereIsOne() {
        let workspace = BoatsWorkspace()
        workspace.loader = { _ in true }
        let ann = person("Ann")
        let id = UUID()
        let draft = workspace.prepare(.saved(id))
        draft.seed(members: [ann], predictions: [:], cant: [:], otherBoats: [:])
        draft.name = "Changed on the wide screen"
        #expect(workspace.existingEditor(for: .saved(id)) === draft)
        let session = UUID(), boat = UUID()
        let sessionDraft = workspace.prepare(.session(session: session, boat: boat))
        #expect(workspace.existingEditor(for: .session(session, boat: boat)) === sessionDraft)
        // No draft open for it, or a new boat: the phone page keeps its own editor, as before.
        #expect(workspace.existingEditor(for: .saved(UUID())) == nil)
        #expect(workspace.existingEditor(for: .saved(nil)) == nil)
        #expect(workspace.existingEditor(for: .session(session, boat: nil)) == nil)
    }

    @Test func deletingTheChosenBoatDropsItsDraftAndChoosesAnother() async {
        let workspace = BoatsWorkspace()
        workspace.loader = { _ in true }
        var deleted: [String] = []
        workspace.deleter = { editor in deleted.append(editor.boatKey); return true }
        let a = SavedBoat(id: UUID(), name: "A", boatType: .four, rigging: .stroke, seats: [])
        let b = SavedBoat(id: UUID(), name: "B", boatType: .four, rigging: .stroke, seats: [])
        workspace.selected = .saved(a.id)
        workspace.reconcile(today: [], boats: [:], saved: [a, b])
        workspace.editor(for: .saved(a.id))?.name = "A changed"
        #expect(await workspace.delete(.saved(a.id)))
        #expect(deleted == [a.id.uuidString])
        #expect(workspace.editor(for: .saved(a.id)) == nil)
        #expect(workspace.selected == .saved(b.id))
        #expect(!workspace.hasUnsavedChanges)
    }

    @Test func aFailedDeleteKeepsTheBoat() async {
        let workspace = BoatsWorkspace()
        workspace.loader = { _ in true }
        workspace.deleter = { _ in false }
        let a = SavedBoat(id: UUID(), name: "A", boatType: .four, rigging: .stroke, seats: [])
        workspace.selected = .saved(a.id)
        workspace.reconcile(today: [], boats: [:], saved: [a])
        #expect(await workspace.delete(.saved(a.id)) == false)
        #expect(workspace.editor(for: .saved(a.id)) != nil)
        #expect(workspace.selected == .saved(a.id))
    }

    // MARK: Fix round 2 — the phone page and a shared draft

    @Test func aCleanSharedDraftReloadsBeforeThePhonePageShowsIt() async {
        let workspace = BoatsWorkspace()
        workspace.loader = { _ in true }
        let ann = person("Ann")
        let cleanKey = BoatKey.saved(UUID())
        let clean = workspace.prepare(cleanKey)
        clean.seed(members: [ann], predictions: [:], cant: [:], otherBoats: [:])
        let dirtyKey = BoatKey.saved(UUID())
        let dirty = workspace.prepare(dirtyKey)
        dirty.seed(members: [ann], predictions: [:], cant: [:], otherBoats: [:])
        dirty.name = "Changed while unfolded"
        var loaded: [String] = []
        workspace.loader = { editor in loaded.append(editor.boatKey); return true }
        // Loaded hours ago and untouched: fetched again so the page can't save over newer changes.
        await workspace.refreshIfClean(cleanKey)
        #expect(loaded == [clean.boatKey])
        // With unsaved changes it is the coach's draft: kept as it is.
        await workspace.refreshIfClean(dirtyKey)
        #expect(loaded == [clean.boatKey])
        #expect(dirty.name == "Changed while unfolded")
    }

    @Test func aCleanBoatBesideAChangedOneInItsSessionIsNotReloaded() async {
        let workspace = BoatsWorkspace()
        workspace.loader = { _ in true }
        let ann = person("Ann")
        let session = UUID()
        let a = BoatKey.session(session: session, boat: UUID()), b = BoatKey.session(session: session, boat: UUID())
        for key in [a, b] {
            workspace.prepare(key).seed(members: [ann], predictions: [:], cant: [:], otherBoats: [:])
        }
        workspace.editor(for: a)?.name = "Changed"
        var loaded = 0
        workspace.loader = { _ in loaded += 1; return true }
        // A move in the session may have touched it: reloading would undo half of that move.
        await workspace.refreshIfClean(b)
        #expect(loaded == 0)
    }

    @Test func backOnADirtySharedDraftAsksFirst() {
        let workspace = BoatsWorkspace()
        workspace.loader = { _ in true }
        let key = BoatKey.saved(UUID())
        let draft = workspace.prepare(key)
        draft.seed(members: [person("Ann")], predictions: [:], cant: [:], otherBoats: [:])
        #expect(workspace.leave(key) == .switched)
        draft.name = "Changed"
        #expect(workspace.leave(key) == .needsConfirm)
        // Another boat's changes don't stop this page going back: they show as Not saved in the list.
        let other = BoatKey.saved(UUID())
        workspace.prepare(other).seed(members: [person("Ben")], predictions: [:], cant: [:], otherBoats: [:])
        #expect(workspace.leave(other) == .switched)
    }

    @Test func discardOnBackDropsThatDraftAndItsSessionsButNotOthers() async {
        let workspace = BoatsWorkspace()
        workspace.loader = { _ in true }
        let ann = person("Ann")
        let session = UUID()
        let a = BoatKey.session(session: session, boat: UUID()), b = BoatKey.session(session: session, boat: UUID())
        let elsewhere = BoatKey.saved(UUID())
        for key in [a, b, elsewhere] {
            workspace.prepare(key).seed(members: [ann], predictions: [:], cant: [:], otherBoats: [:])
            workspace.editor(for: key)?.name = "Changed"
        }
        var loaded: Set<BoatKey> = []
        workspace.loader = { editor in
            if let key = workspace.key(forDragID: editor.boatKey) {
                loaded.insert(key)
                editor.seed(members: [ann], predictions: [:], cant: [:], otherBoats: [:])
            }
            return true
        }
        let report = await workspace.discardDraft(a)
        #expect(report.succeeded)
        // The other boat in the session goes too: a move between them changes both.
        #expect(loaded == [a, b])
        #expect(workspace.dirtyKeys == [elsewhere])
    }

    @Test func reloadCleanRefreshesCleanBoatsOnly() async {
        // Run on every .boatsChanged and when the phone folds or unfolds, whatever the width.
        let workspace = BoatsWorkspace()
        workspace.loader = { _ in true }
        let ann = person("Ann")
        let clean = BoatKey.saved(UUID()), dirty = BoatKey.saved(UUID())
        for key in [clean, dirty] {
            workspace.prepare(key).seed(members: [ann], predictions: [:], cant: [:], otherBoats: [:])
        }
        workspace.editor(for: dirty)?.name = "Changed"
        var loaded: [String] = []
        workspace.loader = { editor in loaded.append(editor.boatKey); return true }
        await workspace.reloadClean()
        #expect(loaded == [clean.dragID])
        #expect(CoachBoatsView.refreshesCleanDrafts(wasWide: true, isWide: false))
        #expect(CoachBoatsView.refreshesCleanDrafts(wasWide: false, isWide: true))
        #expect(!CoachBoatsView.refreshesCleanDrafts(wasWide: true, isWide: true))
    }
}
