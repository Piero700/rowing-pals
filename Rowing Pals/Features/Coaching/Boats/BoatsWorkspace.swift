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
///
/// The server refuses a rower who is still in another boat of the session, so a move between boats
/// is saved in phases: first the boats that lost a rower are stored without the rowers they gained,
/// then every crew is stored in full, then "Keep in Saved boats" changes are applied. If a crew write
/// fails after the server has changed, the workspace keeps what the server had before
/// (`partialSave`): Save again ("Try again") finishes the job, and Discard ("Undo changes") puts
/// every boat back as it was.
@MainActor
@Observable
final class BoatsWorkspace {
    enum SelectOutcome: Equatable { case switched, needsConfirm, busy }

    /// What a Save or Discard did: the errors by boat, or `busy` when another was still running.
    struct SaveReport: Equatable {
        var errors: [BoatKey: String] = [:]
        var busy = false
        var succeeded: Bool { !busy && errors.isEmpty }
    }

    /// A saved boat linked to a session boat, as it was before a save trimmed it.
    struct LinkedSavedBoat {
        let id: UUID
        let draft: BoatService.BoatDraft
    }

    /// A save that failed after the server had changed.
    struct PartialSave {
        /// Each boat the save touched, as the server had it before the first try.
        let before: [BoatKey: CrewBoatViewModel.Stored]
        /// The saved boats linked to those boats, as they were before the first try.
        let savedBoats: [BoatKey: LinkedSavedBoat]
        var errors: [BoatKey: String]
    }

    /// One boat to write: where the server has it now (`editor.stored`) and where it should end up.
    private struct Target {
        let key: BoatKey
        let editor: CrewBoatViewModel
        let goal: CrewBoatViewModel.Stored
    }

    /// The boat shown in the middle (wide) or opened (phone).
    var selected: BoatKey?
    /// The boat the coach chose while there were unsaved changes, waiting on Save / Discard / Cancel.
    private(set) var pendingSelection: BoatKey?
    /// One editor per boat prepared, loaded on creation, then kept.
    private(set) var editors: [BoatKey: CrewBoatViewModel] = [:]
    /// A Save, Discard or restore is running: moves, choosing a boat and reloads wait.
    private(set) var isSaving = false
    /// Set while the server holds a save that failed part-way.
    private(set) var partialSave: PartialSave?
    /// Saved boats a save unlinked whose old crew couldn't be written back yet; Save again retries.
    private(set) var savedBoatsToPutBack: [BoatKey: LinkedSavedBoat] = [:]
    /// The errors of the last Save or Discard that ran, by boat, for the screen to show; empty once
    /// one succeeds.
    private(set) var lastErrors: [BoatKey: String] = [:]
    /// Each session's boats, from the last `reconcile`, so choosing a boat prepares its neighbours.
    @ObservationIgnored private var sessionBoats: [UUID: [BoatKey]] = [:]
    /// The lists from the last `reconcile`, so a delete can choose another boat without waiting for a reload.
    @ObservationIgnored private var lists: (today: [WaterSession], boats: [UUID: [SessionBoat]], saved: [SavedBoat])?

    /// How an editor is loaded; true when it loaded. A seam so tests stay off the network.
    @ObservationIgnored var loader: (CrewBoatViewModel) async -> Bool = { await $0.load() }
    /// Deletes a boat on the server; true when it went. A seam so tests stay off the network.
    @ObservationIgnored var deleter: (CrewBoatViewModel) async -> Bool = { await $0.delete() }
    /// The saved boat linked to a session boat, fetched before a save's first step can trim it.
    @ObservationIgnored var linkedSavedBoat: (BoatKey) async throws -> LinkedSavedBoat? = { try await BoatsWorkspace.fetchLinkedSavedBoat($0) }
    /// Writes a saved boat back as it was.
    @ObservationIgnored var restoreSavedBoat: (LinkedSavedBoat) async throws -> Void = { linked in
        _ = try await BoatService.saveSavedBoat(id: linked.id, linked.draft)
    }

    /// The boats with unsaved changes.
    var dirtyKeys: Set<BoatKey> {
        Set(editors.compactMap { $0.value.isDirty ? $0.key : nil })
    }

    var hasUnsavedChanges: Bool {
        partialSave != nil || !savedBoatsToPutBack.isEmpty || editors.values.contains { $0.isDirty }
    }

    /// The boat's editor, if prepared. A plain lookup, safe to call from a view's body.
    func editor(for key: BoatKey) -> CrewBoatViewModel? { editors[key] }

    /// Creates the boat's editor and starts loading it, unless it exists. Call from `.task` or an
    /// action, not from a body; `reconcile` and `select` prepare the selected boat and its session.
    @discardableResult
    func prepare(_ key: BoatKey) -> CrewBoatViewModel {
        if let editor = editors[key] { return editor }
        let editor = CrewBoatViewModel(mode: key.mode)
        editors[key] = editor
        let loader = loader
        Task { _ = await loader(editor) }
        return editor
    }

    /// The draft the workspace already holds for the boat a phone page opens (`mode`), so folded and
    /// unfolded edit the same boat; nil for a new boat or one with no draft open (the phone page then
    /// keeps its own editor, as before).
    func existingEditor(for mode: CrewBoatViewModel.Mode) -> CrewBoatViewModel? {
        BoatKey(mode: mode).flatMap { editors[$0] }
    }

    /// Before the phone page shows a shared draft: a boat with nothing unsaved is fetched again, so a
    /// draft loaded the last time the phone was unfolded can't save over newer changes. Skipped while
    /// saving, after a part-way save, and when another boat in its session has changes (a move between
    /// them changes both, so reloading one would undo half of it) — the same rule as `reloadClean`.
    func refreshIfClean(_ key: BoatKey) async {
        guard !isSaving, partialSave == nil, let editor = editors[key], !editor.isDirty else { return }
        if let session = key.sessionId, dirtyKeys.contains(where: { $0.sessionId == session }) { return }
        _ = await loader(editor)
    }

    /// Back on the phone page editing `key`'s draft: `needsConfirm` when that boat has unsaved changes
    /// (or a part-way save touched it), so the page asks "Save changes?"; other boats' changes stay
    /// and show as Not saved in the list.
    func leave(_ key: BoatKey) -> SelectOutcome {
        guard !isSaving else { return .busy }
        let touched = editors[key]?.isDirty == true || partialSave?.before[key] != nil
        return touched ? .needsConfirm : .switched
    }

    /// "Save changes?" → Discard on the phone page: drops that boat's draft and the drafts of the other
    /// changed boats in its session (a move between them changes both), reloading them. After a
    /// part-way save only Undo changes can put the server back, so it discards everything.
    func discardDraft(_ key: BoatKey) async -> SaveReport {
        if partialSave != nil || !savedBoatsToPutBack.isEmpty { return await discardAll() }
        guard !isSaving else { return SaveReport(busy: true) }
        isSaving = true
        defer { isSaving = false }
        var errors: [BoatKey: String] = [:]
        let dropping = dirtyKeys.filter { $0 == key || ($0.sessionId != nil && $0.sessionId == key.sessionId) }
        for dropped in dropping.union([key]).sorted(by: { $0.dragID < $1.dragID }) {
            guard let editor = editors[dropped] else { continue }
            lastErrors[dropped] = nil
            if await !loader(editor) { errors[dropped] = editor.errorMessage ?? "Couldn’t load the boat." }
        }
        lastErrors.merge(errors) { _, new in new }
        return SaveReport(errors: errors)
    }

    /// Deletes the boat; on success its draft goes and, if it was shown, another boat is chosen from
    /// the last lists, so the screen moves on even if the reload that follows fails. Refused while saving.
    func delete(_ key: BoatKey) async -> Bool {
        guard !isSaving, let editor = editors[key] else { return false }
        isSaving = true
        let deleted = await deleter(editor)
        isSaving = false
        guard deleted else { return false }
        editors[key] = nil
        lastErrors[key] = nil
        if pendingSelection == key { pendingSelection = nil }
        if let lists {
            var boats = lists.boats
            if let session = key.sessionId { boats[session]?.removeAll { $0.id == key.boatId } }
            let saved = lists.saved.filter { BoatKey.saved($0.id) != key }
            reconcile(today: lists.today, boats: boats, saved: saved)
        } else if selected == key {
            selected = nil
        }
        return true
    }

    /// Loads one boat again, after its load failed ("Try again"). Does nothing while saving.
    @discardableResult
    func reload(_ key: BoatKey) async -> Bool {
        guard !isSaving, let editor = editors[key] else { return false }
        return await loader(editor)
    }

    /// The boat a seat drag came from (`CrewDragItem.Source.seat(boat:)`), among the prepared boats.
    func key(forDragID id: String) -> BoatKey? {
        editors.keys.first { $0.dragID == id }
    }

    // MARK: Choosing a boat

    /// Shows `key`, unless there are unsaved changes and it is another boat: then it waits in
    /// `pendingSelection` for `saveAndContinue`, `discardAndContinue` or `cancelPending`.
    func select(_ key: BoatKey) -> SelectOutcome {
        guard !isSaving else { return .busy }
        if key == selected { return .switched }
        guard !hasUnsavedChanges else {
            pendingSelection = key
            return .needsConfirm
        }
        show(key)
        return .switched
    }

    /// "Save changes?" → Save: saves every changed boat, then shows the boat waiting, if all saved.
    /// On a failure it stays on the current boat and returns the errors.
    func saveAndContinue() async -> SaveReport {
        let report = await saveAll()
        guard !report.busy else { return report }
        if report.succeeded, let pendingSelection { show(pendingSelection) }
        pendingSelection = nil
        return report
    }

    /// "Save changes?" → Discard: drops every draft (undoing a part-way save), then shows the boat
    /// waiting. On a failure it stays on the current boat and returns the errors.
    func discardAndContinue() async -> SaveReport {
        let report = await discardAll()
        guard !report.busy else { return report }
        if report.succeeded, let pendingSelection { show(pendingSelection) }
        pendingSelection = nil
        return report
    }

    /// "Save changes?" → Cancel: stays on the current boat with its drafts.
    func cancelPending() {
        pendingSelection = nil
    }

    private func show(_ key: BoatKey) {
        selected = key
        prepare(key)
        if let session = key.sessionId {
            for neighbour in sessionBoats[session] ?? [] { prepare(neighbour) }
        }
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

    /// After the boat list has loaded: drops the editors of boats that no longer exist, moves the
    /// selection to `fallbackSelection` when there is none or its boat was deleted, and prepares the
    /// selected boat and the other boats of its session. Call it only with a list that loaded, or
    /// every draft goes. Does nothing while saving.
    func reconcile(today: [WaterSession], boats: [UUID: [SessionBoat]], saved: [SavedBoat]) {
        guard !isSaving else { return }
        lists = (today, boats, saved)
        var existing = Set(saved.map { BoatKey.saved($0.id) })
        var bySession: [UUID: [BoatKey]] = [:]
        for (session, list) in boats {
            let keys = list.sorted { $0.position < $1.position }.map { BoatKey.session(session: session, boat: $0.id) }
            bySession[session] = keys
            existing.formUnion(keys)
        }
        sessionBoats = bySession
        for key in editors.keys where !existing.contains(key) { editors[key] = nil }
        if let pendingSelection, !existing.contains(pendingSelection) { self.pendingSelection = nil }
        if let selected, existing.contains(selected) {
            show(selected)
        } else if let fallback = fallbackSelection(today: today, boats: boats, saved: saved) {
            show(fallback)
        } else {
            selected = nil
        }
    }

    // MARK: Moves

    /// Puts `person` into `seat` of the boat `to`, swapping with whoever sits there.
    /// - `from == nil`: from Not seated. Refused if `to` won't take them (can't make it, or in
    ///   another boat).
    /// - `from == to`: a move inside the boat.
    /// - Otherwise both must be boats of the same water session: the rower and the seat's occupant
    ///   change boats together. Saved boats and session boats never exchange rowers.
    /// "Can't make it" rowers are refused everywhere, as the occupant too. Refused while saving, or
    /// while either boat is loading or hasn't loaded. A refusal changes nothing.
    @discardableResult
    func move(_ person: UUID, from: BoatKey?, to: BoatKey, seat: Int) -> Bool {
        guard !isSaving, let target = editors[to], isSettled(target), BoatRules.seats(target.type).contains(seat),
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
              let source = editors[from], isSettled(source),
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

    private func isSettled(_ editor: CrewBoatViewModel) -> Bool { editor.isReady && !editor.isLoading }

    // MARK: Saving

    /// Saves every changed boat, in three phases:
    /// 1. boats that lose a rower to another changed boat are stored without the rowers they gain;
    /// 2. every crew is stored in full.
    ///    Both keep each boat's link to its saved boat as the server has it, so a failure here never
    ///    changes links, and Undo (`discardAll`) puts the crews back exactly;
    /// 3. once every crew is in place, the boats whose "Keep in Saved boats" changed are stored with
    ///    the new choice. A boat that unlinks gets its saved boat back as it was before phase 2
    ///    wrote to it. A failure here isn't a part-way save: the crews are complete, the boat stays
    ///    dirty with only that change, and Save again finishes it.
    ///
    /// Every boat's name is checked first: with any problem nothing is written. Boats that saved
    /// become clean; a boat that failed keeps its draft. After a phase 1 or 2 failure that changed the
    /// server, `partialSave` holds what it had before. Save again ("Try again") also retries saved
    /// boats still to put back. Refused (`busy`) while another Save or Discard runs.
    func saveAll() async -> SaveReport {
        let report = await saveEveryBoat()
        if !report.busy { lastErrors = report.errors }
        return report
    }

    private func saveEveryBoat() async -> SaveReport {
        guard !isSaving else { return SaveReport(busy: true) }
        let changed = dirtyKeys.sorted { $0.dragID < $1.dragID }.compactMap { key in
            editors[key].map { Target(key: key, editor: $0, goal: $0.current) }
        }
        var errors: [BoatKey: String] = [:]
        for target in changed {
            if let problem = target.editor.problem { errors[target.key] = problem }
        }
        guard errors.isEmpty else { return SaveReport(errors: errors) }
        guard !changed.isEmpty || partialSave != nil || !savedBoatsToPutBack.isEmpty else { return SaveReport() }

        isSaving = true
        defer { isSaving = false }
        for target in changed { target.editor.errorMessage = nil }

        // What the server has before this save, kept from the first try after a part-way failure.
        var before = partialSave?.before ?? [:]
        var savedBoats = partialSave?.savedBoats ?? [:]
        for target in changed where before[target.key] == nil { before[target.key] = target.editor.stored }

        let trimmed = needsFirstStep(changed)
        // Phases 1 and 2 write a linked saved boat too: keep it as it was, to put back on Undo or
        // when phase 3 unlinks it.
        for target in changed where target.editor.stored.keepSaved && savedBoats[target.key] == nil
            && (trimmed.contains(target.key) || !target.goal.keepSaved) {
            do {
                if let linked = try await linkedSavedBoat(target.key) { savedBoats[target.key] = linked }
            } catch {
                errors[target.key] = fail(target.editor, error)
            }
        }
        guard errors.isEmpty else {
            partialSave?.errors = errors
            return SaveReport(errors: errors)
        }

        // Phases 1 and 2: the crews, with each boat's link as the server has it.
        var wrote = false
        for target in changed where trimmed.contains(target.key) {
            do {
                try await target.editor.store(firstStep(target))
                wrote = true
            } catch {
                errors[target.key] = fail(target.editor, error)
            }
        }
        for target in changed where errors[target.key] == nil {
            var crew = target.goal
            crew.keepSaved = target.editor.stored.keepSaved
            guard crew != target.editor.stored else { continue }
            do {
                try await target.editor.store(crew)
                wrote = true
            } catch {
                errors[target.key] = fail(target.editor, error)
            }
        }
        guard errors.isEmpty else {
            if wrote || partialSave != nil {
                partialSave = PartialSave(before: before, savedBoats: savedBoats, errors: errors)
            }
            finish(changed, wrote: wrote)
            return SaveReport(errors: errors)
        }
        partialSave = nil

        // Phase 3: "Keep in Saved boats" changes, once every crew is in place.
        for target in changed where target.goal.keepSaved != target.editor.stored.keepSaved {
            do {
                try await target.editor.store(target.goal)
                wrote = true
            } catch {
                errors[target.key] = fail(target.editor, error)
                continue
            }
            if !target.goal.keepSaved, let linked = savedBoats[target.key] { savedBoatsToPutBack[target.key] = linked }
        }
        errors.merge(await putBackSavedBoats()) { first, _ in first }
        finish(changed, wrote: wrote)
        return SaveReport(errors: errors)
    }

    /// Writes back the saved boats a save unlinked; those that fail stay owed.
    private func putBackSavedBoats() async -> [BoatKey: String] {
        var errors: [BoatKey: String] = [:]
        for (key, linked) in savedBoatsToPutBack.sorted(by: { $0.key.dragID < $1.key.dragID }) {
            do {
                try await restoreSavedBoat(linked)
                savedBoatsToPutBack[key] = nil
            } catch {
                errors[key] = "Saved, but couldn’t put the saved boat back as it was. \(error.localizedDescription)"
            }
        }
        return errors
    }

    private func finish(_ changed: [Target], wrote: Bool) {
        for target in changed { target.editor.markCleanIfStored() }
        if wrote { NotificationCenter.default.post(name: .boatsChanged, object: nil) }
    }

    /// Drops every draft. After a part-way save it first puts every boat it touched back as the server
    /// had it (the same two steps toward the old crews, then the saved boats); if that fails it stays
    /// in `partialSave` with the drafts kept. A boat deleted since (its editor gone) can't be put back
    /// and is reported. Saved boats still owed from an unlink are written back. Then it reloads the
    /// changed boats and the other open boats of their sessions; a boat that fails to reload keeps its
    /// draft and reports an error.
    func discardAll() async -> SaveReport {
        let report = await discardEveryBoat()
        if !report.busy { lastErrors = report.errors }
        return report
    }

    private func discardEveryBoat() async -> SaveReport {
        guard !isSaving else { return SaveReport(busy: true) }
        isSaving = true
        defer { isSaving = false }
        var errors: [BoatKey: String] = [:]
        var reload = dirtyKeys
        if let partial = partialSave {
            let gone = partial.before.keys.filter { editors[$0] == nil }
            for key in gone { errors[key] = "That boat was deleted, so it couldn’t be put back." }
            let kept = partial.before.filter { editors[$0.key] != nil }
            let restoring = await restore(PartialSave(before: kept, savedBoats: partial.savedBoats, errors: [:]))
            guard restoring.isEmpty else {
                partialSave = PartialSave(before: kept, savedBoats: partial.savedBoats, errors: restoring)
                return SaveReport(errors: errors.merging(restoring) { first, _ in first })
            }
            partialSave = nil
            reload.formUnion(kept.keys)
        }
        errors.merge(await putBackSavedBoats()) { first, _ in first }
        let sessions = Set(reload.compactMap(\.sessionId))
        for (key, editor) in editors where reload.contains(key) || key.sessionId.map(sessions.contains) == true {
            if await !loader(editor) { errors[key] = editor.errorMessage ?? "Couldn’t load the boat." }
        }
        return SaveReport(errors: errors)
    }

    /// Writes every boat in `partial` back as it was (links never changed in a part-way save), then
    /// its saved boats.
    private func restore(_ partial: PartialSave) async -> [BoatKey: String] {
        let targets = partial.before.sorted { $0.key.dragID < $1.key.dragID }.compactMap { key, goal in
            editors[key].map { Target(key: key, editor: $0, goal: goal) }
        }.filter { $0.editor.stored != $0.goal }
        let trimmed = needsFirstStep(targets)
        var errors: [BoatKey: String] = [:]
        for target in targets where trimmed.contains(target.key) {
            do { try await target.editor.store(firstStep(target)) } catch { errors[target.key] = fail(target.editor, error) }
        }
        for target in targets where errors[target.key] == nil {
            do { try await target.editor.store(target.goal) } catch { errors[target.key] = fail(target.editor, error) }
        }
        if errors.isEmpty {
            for (key, linked) in partial.savedBoats {
                do { try await restoreSavedBoat(linked) } catch { errors[key] = "Couldn’t put the saved boat back. \(error.localizedDescription)" }
            }
        }
        NotificationCenter.default.post(name: .boatsChanged, object: nil)
        return errors
    }

    /// The session boats that lose a rower to another boat being written: they need the first step.
    private func needsFirstStep(_ targets: [Target]) -> Set<BoatKey> {
        var result = Set<BoatKey>()
        for target in targets where target.key.sessionId != nil {
            let leavers = Set(target.editor.stored.seats.values).subtracting(target.goal.seats.values)
            let goesElsewhere = targets.contains { other in
                other.key != target.key && other.key.sessionId == target.key.sessionId
                    && !leavers.isDisjoint(with: other.goal.seats.values)
            }
            if goesElsewhere { result.insert(target.key) }
        }
        return result
    }

    /// The goal with only the rowers the server already has in the boat, keeping the server's
    /// keep-saved choice, so it frees the leavers without taking anyone still in another boat.
    private func firstStep(_ target: Target) -> CrewBoatViewModel.Stored {
        let onBoard = Set(target.editor.stored.seats.values)
        var step = target.goal
        step.seats = target.goal.seats.filter { onBoard.contains($0.value) }
        step.keepSaved = target.editor.stored.keepSaved
        return step
    }

    /// Reloads the open boats with nothing unsaved in their session, after the boats changed
    /// elsewhere (`.boatsChanged`). Does nothing while saving or after a part-way save.
    func reloadClean() async {
        guard !isSaving, partialSave == nil else { return }
        let busy = Set(dirtyKeys.compactMap(\.sessionId))
        for (key, editor) in editors where !editor.isDirty && !(key.sessionId.map(busy.contains) ?? false) {
            _ = await loader(editor)
        }
    }

    private func fail(_ editor: CrewBoatViewModel, _ error: Error) -> String {
        let text = "Couldn’t save the boat. \(error.localizedDescription)"
        editor.errorMessage = text
        return text
    }

    private static func fetchLinkedSavedBoat(_ key: BoatKey) async throws -> LinkedSavedBoat? {
        guard case .session(let session, let boat) = key,
              let id = try await BoatService.boats(ofSessions: [session]).first(where: { $0.id == boat })?.savedBoatId
        else { return nil }
        let saved = try await BoatService.savedBoat(id)
        return LinkedSavedBoat(id: id, draft: BoatService.BoatDraft(name: saved.name, setup: saved.setup,
                                                                    seats: saved.seats, colour: saved.colour))
    }
}
