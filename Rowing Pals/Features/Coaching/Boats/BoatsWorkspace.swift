//
//  BoatsWorkspace.swift
//  Rowing Pals
//

import Foundation

/// The coach Boats tab's shared editor model (decision 118). It holds a draft of every boat the
/// coach has opened, and lives with the tab rather than a layout, so folding or unfolding keeps the
/// drafts and the selection.
///
/// Taps and drags only change drafts. One Save (`saveAll`) stores every changed boat together.
/// Choosing another boat while anything is unsaved asks "Save changes?" (`select` returns
/// `.needsConfirm`). Rowers move between boats of one water session; saved boats and session boats
/// never exchange rowers, and "Can't make it" rowers never go onto a seat.
@MainActor
@Observable
final class BoatsWorkspace {
    enum SelectOutcome: Equatable { case switched, needsConfirm }

    /// The boat shown in the middle (wide) or opened (phone).
    var selected: BoatKey?
    /// The boat the coach chose while there were unsaved changes, waiting on Save / Discard / Cancel.
    private(set) var pendingSelection: BoatKey?
    /// One editor per boat opened, created and loaded on first use, then kept.
    private(set) var editors: [BoatKey: CrewBoatViewModel] = [:]
    private(set) var isSaving = false

    /// How an editor is loaded; the default fetches the boat. A seam so tests stay off the network.
    @ObservationIgnored var loader: (CrewBoatViewModel) async -> Void = { await $0.load() }

    /// The boats with unsaved changes.
    var dirtyKeys: Set<BoatKey> {
        Set(editors.compactMap { $0.value.isDirty ? $0.key : nil })
    }

    var hasUnsavedChanges: Bool { editors.values.contains { $0.isDirty } }

    /// The boat's editor, created and loading on first use.
    func editor(for key: BoatKey) -> CrewBoatViewModel {
        if let editor = editors[key] { return editor }
        let editor = CrewBoatViewModel(mode: key.mode)
        editors[key] = editor
        let loader = loader
        Task { await loader(editor) }
        return editor
    }

    /// The boat a seat drag came from (`CrewDragItem.Source.seat(boat:)`), among the opened boats.
    func key(forDragID id: String) -> BoatKey? {
        editors.keys.first { $0.dragID == id }
    }

    // MARK: Choosing a boat

    /// Shows `key`, unless there are unsaved changes and it is another boat: then it waits in
    /// `pendingSelection` for `saveAndContinue`, `discardAndContinue` or `cancelPending`.
    func select(_ key: BoatKey) -> SelectOutcome {
        if key == selected { return .switched }
        guard dirtyKeys.isEmpty else {
            pendingSelection = key
            return .needsConfirm
        }
        selected = key
        return .switched
    }

    /// "Save changes?" → Save: saves every changed boat, then shows the boat waiting, if all saved.
    /// On a failure it stays on the current boat and returns the errors.
    func saveAndContinue() async -> [BoatKey: String] {
        let errors = await saveAll()
        if errors.isEmpty, let pendingSelection { selected = pendingSelection }
        pendingSelection = nil
        return errors
    }

    /// "Save changes?" → Discard: drops every draft, then shows the boat waiting.
    func discardAndContinue() async {
        await discardAll()
        if let pendingSelection { selected = pendingSelection }
        pendingSelection = nil
    }

    /// "Save changes?" → Cancel: stays on the current boat with its drafts.
    func cancelPending() {
        pendingSelection = nil
    }

    /// The boat to show with none chosen: the first boat of today's first session that has one, then
    /// the first saved boat, then none.
    func fallbackSelection(today: [WaterSession], boats: [UUID: [SessionBoat]], saved: [SavedBoat]) -> BoatKey? {
        for session in today {
            if let boat = (boats[session.id] ?? []).min(by: { $0.position < $1.position }) {
                return .session(session: session.id, boat: boat.id)
            }
        }
        return saved.first.map { .saved($0.id) }
    }

    /// After the boat list has loaded: drops the editors of boats that no longer exist, and moves the
    /// selection to `fallbackSelection` when there is none or its boat was deleted. Call it only with
    /// a list that loaded, or every draft goes.
    func reconcile(today: [WaterSession], boats: [UUID: [SessionBoat]], saved: [SavedBoat]) {
        var existing = Set(saved.map { BoatKey.saved($0.id) })
        for boat in boats.values.joined() { existing.insert(.session(session: boat.sessionId, boat: boat.id)) }
        for key in editors.keys where !existing.contains(key) { editors[key] = nil }
        if let pendingSelection, !existing.contains(pendingSelection) { self.pendingSelection = nil }
        if selected.map({ !existing.contains($0) }) ?? true {
            selected = fallbackSelection(today: today, boats: boats, saved: saved)
        }
    }

    // MARK: Moves

    /// Puts `person` into `seat` of the boat `to`, swapping with whoever sits there.
    /// - `from == nil`: from Not seated. Refused if `to` won't take them (can't make it, or in
    ///   another boat).
    /// - `from == to`: a move inside the boat.
    /// - Otherwise both must be boats of the same water session: the rower and the seat's occupant
    ///   change boats together. Saved boats and session boats never exchange rowers.
    /// "Can't make it" rowers are refused everywhere, as the occupant too. A refusal changes nothing.
    @discardableResult
    func move(_ person: UUID, from: BoatKey?, to: BoatKey, seat: Int) -> Bool {
        guard let target = editors[to], target.hasLoaded, BoatRules.seats(target.type).contains(seat),
              !target.isCantMakeIt(person) else { return false }
        guard let from else {
            guard target.canDrop(person) else { return false }
            target.place(person, at: seat)
            return target.seats[seat] == person
        }
        if from == to {
            guard let fromSeat = target.seat(of: person) else { return false }
            target.swap(fromSeat, seat)
            return true
        }
        guard let session = to.sessionId, from.sessionId == session,
              let source = editors[from], source.hasLoaded,
              let fromSeat = source.seat(of: person), target.seat(of: person) == nil else { return false }
        let occupant = target.seats[seat]
        if let occupant, target.isCantMakeIt(occupant) || source.isCantMakeIt(occupant) { return false }

        target.assign(person, toSeat: seat)
        source.assign(occupant, toSeat: fromSeat)
        target.setOtherBoat(nil, for: person)
        source.setOtherBoat(target.name, for: person)
        if let occupant {
            source.setOtherBoat(nil, for: occupant)
            target.setOtherBoat(source.name, for: occupant)
        }
        // The session's other open boats see who now sits where.
        for (key, editor) in editors where key.sessionId == session && key != from && key != to {
            editor.setOtherBoat(target.name, for: person)
            if let occupant { editor.setOtherBoat(source.name, for: occupant) }
        }
        return true
    }

    /// A drop on `seat` of the boat `key`: a seat drag moves whoever sits in that seat of its boat; a
    /// rower dragged from the list comes from Not seated (or from their boat in the same session).
    @discardableResult
    func drop(_ item: CrewDragItem, on key: BoatKey, seat: Int) -> Bool {
        switch item.source {
        case .seat(let boat, let fromSeat):
            guard let fromKey = self.key(forDragID: boat), let person = editors[fromKey]?.seats[fromSeat] else { return false }
            return move(person, from: fromKey, to: key, seat: seat)
        case .person(let person):
            let from = editors.first { $0.key.sessionId != nil && $0.key.sessionId == key.sessionId && $0.value.seat(of: person) != nil }?.key
            return move(person, from: from, to: key, seat: seat)
        }
    }

    // MARK: Saving

    /// Saves every changed boat and returns the errors by boat. Saved boats become clean; a boat that
    /// failed keeps its draft and stays dirty.
    ///
    /// The server refuses a rower who is still in another boat of the session, so boats that lost a
    /// rower to another changed boat are first stored without the rowers they gained; then every
    /// draft is stored in full. That way a swap between two boats saves too.
    func saveAll() async -> [BoatKey: String] {
        isSaving = true
        defer { isSaving = false }
        let changed = dirtyKeys.sorted { $0.dragID < $1.dragID }.compactMap { key in editors[key].map { (key, $0) } }
        var errors: [BoatKey: String] = [:]
        for (_, editor) in changed { editor.errorMessage = nil }

        for (key, editor) in changed where key.sessionId != nil {
            let movedOn = editor.leavers.contains { person in
                changed.contains { $0.0 != key && $0.0.sessionId == key.sessionId && $0.1.seat(of: person) != nil }
            }
            guard movedOn else { continue }
            if await !editor.saveWithoutNewcomers() { errors[key] = message(editor) }
        }
        for (key, editor) in changed where errors[key] == nil {
            if await !editor.save() { errors[key] = message(editor) }
        }
        return errors
    }

    /// Drops every draft: reloads the changed boats, and the other open boats of their sessions so
    /// who-is-in-which-boat is right again.
    func discardAll() async {
        let dirty = dirtyKeys
        let sessions = Set(dirty.compactMap(\.sessionId))
        let keys = editors.keys.filter { key in dirty.contains(key) || key.sessionId.map(sessions.contains) == true }
        for key in keys {
            guard let editor = editors[key] else { continue }
            editor.errorMessage = nil
            await loader(editor)
        }
    }

    /// Reloads the open boats with nothing unsaved in their session, after the boats changed
    /// elsewhere (`.boatsChanged`).
    func reloadClean() async {
        let busy = Set(dirtyKeys.compactMap(\.sessionId))
        for (key, editor) in editors where !editor.isDirty && !(key.sessionId.map(busy.contains) ?? false) {
            await loader(editor)
        }
    }

    private func message(_ editor: CrewBoatViewModel) -> String {
        editor.errorMessage ?? editor.problem ?? "Couldn’t save the boat."
    }
}
