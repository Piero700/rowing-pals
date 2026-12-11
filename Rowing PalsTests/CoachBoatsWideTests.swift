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
}
