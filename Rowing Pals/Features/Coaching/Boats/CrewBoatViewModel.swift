//
//  CrewBoatViewModel.swift
//  Rowing Pals
//

import Foundation
import PaceEngine

/// Crew a boat (CoachBoatEdit; decisions 67, 70, 74, 87): its name, type, rigging (custom too) and
/// colour, and who sits where.
/// In a water session the picker offers the rowers who said they can make it (decision 68) — those
/// who can't are shown greyed with their reason — and nobody already in another of its boats; a
/// saved boat offers everyone. Saving a sent boat with changes makes it Not sent again.
@MainActor
@Observable
final class CrewBoatViewModel {
    enum Mode: Equatable {
        case session(UUID, boat: UUID?)
        case saved(UUID?)
    }

    /// One rower the picker offers for the chosen seat.
    struct Candidate: Identifiable, Equatable {
        let member: ClubMember
        let detail: String
        let fits: Bool
        /// A cox offered for a rowing seat: tagged **Cox** in the list (decision 78).
        let isCox: Bool
        /// Why they can't be chosen: "Can’t make it · “Away”", "In W1 four".
        let blockedReason: String?
        /// Their seat in this boat already, if any ("Seat 3").
        let currentSeat: Int?
        var id: UUID { member.id }
    }

    let mode: Mode

    var name = "" { didSet { if name != oldValue { touch() } } }
    var type: BoatType = .four {
        didSet {
            guard type != oldValue else { return }
            touch()
            let kept = BoatRules.seats(seats.map { BoatSeat(seat: $0.key, userId: $0.value) }, fittingInto: type)
            seats = Dictionary(kept.map { ($0.seat, $0.userId) }, uniquingKeysWith: { first, _ in first })
            if let selectedSeat, !BoatRules.seats(type).contains(selectedSeat) { self.selectedSeat = nil }
            // Custom sides are per seat, so a new boat type starts from the standard rig.
            if rigging == .custom { sides = type.isSculling ? nil : BoatRules.standardSides(type, rigging: .stroke) }
        }
    }
    /// Stroke-rigged, bow-rigged or custom (decision 74). Choosing Custom starts from the rig the
    /// boat had, ready to move single oars across with ⇄.
    var rigging: Rigging = .stroke {
        didSet {
            guard rigging != oldValue else { return }
            touch()
            if rigging == .custom {
                if sides?.count != type.rowers {
                    sides = BoatRules.standardSides(type, rigging: oldValue == .bow ? .bow : .stroke)
                }
            } else {
                sides = nil
            }
        }
    }
    /// Custom rigging's sides, bow first ("SBBS").
    private(set) var sides: String? { didSet { if sides != oldValue { touch() } } }

    var setup: BoatSetup { BoatSetup(type: type, rigging: rigging, sides: sides) }
    /// The boat's colour, "#RRGGBB", or nil for none (decision 87): a swatch or any colour.
    var colour: String? { didSet { if colour != oldValue { touch() } } }
    /// Seat → rower.
    private(set) var seats: [Int: UUID] = [:] { didSet { if seats != oldValue { touch() } } }
    var selectedSeat: Int?
    var keepSaved = true { didSet { if keepSaved != oldValue { touch() } } }
    /// Any seat, name, type, rigging, colour or keep-saved change since the boat was loaded or last
    /// saved (decision 118): the workspace asks "Save changes?" before leaving it.
    private(set) var isDirty = false
    /// Counts real changes, so a save can tell whether anything changed while it was in flight.
    @ObservationIgnored private var revision = 0
    /// The boat as the server last had it (as loaded or last written). The workspace saves moves
    /// between boats from it, and restores it after a save that failed part-way.
    struct Stored: Equatable {
        var name: String
        var setup: BoatSetup
        var seats: [Int: UUID]
        var colour: String?
        var keepSaved: Bool

        var draft: BoatService.BoatDraft {
            BoatService.BoatDraft(name: name, setup: setup,
                                  seats: seats.map { BoatSeat(seat: $0.key, userId: $0.value) }.sorted { $0.seat < $1.seat },
                                  colour: BoatPalette.normalised(colour))
        }
    }

    @ObservationIgnored private(set) var stored = Stored(name: "", setup: BoatSetup(type: .four, rigging: .stroke, sides: nil),
                                                         seats: [:], colour: nil, keepSaved: true)
    /// While a load applies what it fetched: those changes are not edits.
    @ObservationIgnored private var isApplying = false

    /// The draft as it stands, in the shape `stored` has.
    var current: Stored {
        Stored(name: name, setup: setup, seats: seats, colour: colour, keepSaved: keepSaved)
    }

    private func touch() {
        guard !isApplying else { return }
        revision += 1
        isDirty = true
    }

    /// Names this boat in a drag: a seat drag is only accepted by the boat it came from (for now).
    @ObservationIgnored let boatKey: String

    private(set) var members: [ClubMember] = []
    private var rosterInfo: [UUID: (category: RowerCategory, prediction: String?, predictionSeconds: Double?)] = [:]
    private(set) var session: WaterSession?
    private var available: Set<UUID>?
    private var cant: [UUID: String?] = [:]
    private var otherBoats: [UUID: String] = [:]
    /// A load has finished, whether or not it worked (the view stops showing progress).
    private(set) var hasLoaded = false
    /// The boat loaded (or was seeded) at least once, so its seats and lists can be trusted.
    private(set) var isReady = false
    /// A load is fetching; moves between boats wait for it.
    private(set) var isLoading = false
    private(set) var isSaving = false
    var errorMessage: String?

    private var calendar: Calendar { .current }

    /// What a save does with a draft and its keep-saved choice; the default stores the boat for this
    /// mode. A seam so tests can inject failures.
    @ObservationIgnored var saver: (BoatService.BoatDraft, Bool) async throws -> Void = { _, _ in }

    init(mode: Mode) {
        self.mode = mode
        switch mode {
        case .session(_, let boat): boatKey = (boat ?? UUID()).uuidString
        case .saved(let id): boatKey = (id ?? UUID()).uuidString
        }
        saver = { [weak self] draft, keepSaved in try await self?.defaultSave(draft, keepSaved: keepSaved) }
    }

    /// Fills the roster (and, optionally, the seats) without the network, for tests and previews; the
    /// boat counts as loaded and unchanged.
    func seed(members: [ClubMember], predictions: [UUID: Double], cant: [UUID: String?], otherBoats: [UUID: String],
              seats: [Int: UUID]? = nil, available: Set<UUID>? = nil) {
        self.members = members
        self.available = available
        for (id, seconds) in predictions {
            rosterInfo[id] = (.novice, Self.predictedTime(seconds), seconds)
        }
        self.cant = cant
        self.otherBoats = otherBoats
        if let seats { self.seats = seats }
        stored = current
        isDirty = false
        hasLoaded = true
        isReady = true
    }

    /// Predicted 2k seconds by rower.
    private var predictions: [UUID: Double] {
        rosterInfo.compactMapValues(\.predictionSeconds)
    }

    /// The seated rowers' predicted 2k under their seats ("7:01"); seats without a prediction have none.
    var seatTimes: [Int: String] {
        let predictions = predictions
        return seats.compactMapValues { person in predictions[person].flatMap { Self.predictedTime($0) } }
    }

    var crewAverages: CrewRules.Averages {
        CrewRules.averages(seats: seats, predictions: predictions, setup: setup)
    }

    /// Can this rower be dragged onto a seat? Not if they can't make it, nor if they're in another boat.
    func canDrop(_ person: UUID) -> Bool {
        !cant.keys.contains(person) && otherBoats[person] == nil
    }

    var isNew: Bool {
        switch mode {
        case .session(_, let boat): boat == nil
        case .saved(let id): id == nil
        }
    }
    var isSessionBoat: Bool { if case .session = mode { true } else { false } }

    func member(_ id: UUID?) -> ClubMember? { members.first { $0.id == id } }

    func side(of seat: Int) -> RowingSide? { BoatRules.side(ofSeat: seat, setup: setup) }

    /// ⇄: this seat's oar goes to the other side, and the rigging becomes custom.
    func flip(_ seat: Int) {
        let flipped = BoatRules.flipping(seat, in: setup)
        rigging = .custom
        sides = flipped.sides
    }

    /// "Choose for seat 2 · stroke side".
    var pickerTitle: String? {
        guard let seat = selectedSeat else { return nil }
        let title = BoatRules.seatTitle(seat, type: type)
        let base = "Choose for \(title.prefix(1).lowercased() + title.dropFirst())"
        return side(of: seat).map { "\(base) · \($0.label.lowercased())" } ?? base
    }

    /// "Available Sat 07:00", or nil without answers to check.
    var availabilityCaption: String? {
        guard let session, available != nil else { return nil }
        let weekday = CalendarRules.weekdayShort(session.startsAt, calendar: calendar).capitalized
        return "Available \(weekday) \(CalendarRules.time(session.startsAt, calendar: calendar))"
    }

    /// "4 haven’t answered yet" under the picker, when there are answers to check.
    var unansweredNote: String? {
        guard let available else { return nil }
        let count = members.filter { !available.contains($0.id) && cant[$0.id] == nil && otherBoats[$0.id] == nil }.count
        guard count > 0 else { return nil }
        return "Only rowers who said they can make it are offered. \(count) \(count == 1 ? "hasn’t" : "haven’t") answered yet."
    }

    /// Who the picker offers for the chosen seat: fitting their side first (coxes first for the cox
    /// seat), then by name; those who can't be chosen next, and those already in this boat at the
    /// bottom (user, 2026-11-03).
    var candidates: [Candidate] {
        guard let seat = selectedSeat else { return [] }
        let seatSide = side(of: seat)
        let seatOf = Dictionary(seats.map { ($0.value, $0.key) }, uniquingKeysWith: { first, _ in first })
        let list = members.compactMap { member -> Candidate? in
            var blocked: String?
            if let other = otherBoats[member.id] {
                blocked = "In \(other)"
            } else if let reason = cant[member.id] {
                blocked = "Can’t make it" + (reason.flatMap { $0 }.map { " · “\($0)”" } ?? "")
            } else if let available, !available.contains(member.id) {
                return nil
            }
            // The cox seat puts coxes first; a rowing seat tags a cox instead (decision 78).
            let fits = BoatRules.suits(member.side, seat: seat, seatSide: seatSide)
            return Candidate(member: member, detail: detail(member), fits: fits, isCox: seat > 0 && member.side == .cox,
                             blockedReason: blocked, currentSeat: seatOf[member.id])
        }
        return list.sorted { a, b in
            if (a.currentSeat == nil) != (b.currentSeat == nil) { return a.currentSeat == nil }
            if (a.blockedReason == nil) != (b.blockedReason == nil) { return a.blockedReason == nil }
            if a.fits != b.fits { return a.fits }
            return a.member.displayName.localizedCaseInsensitiveCompare(b.member.displayName) == .orderedAscending
        }
    }

    /// One rower in the wide screen's Not seated column (decision 118).
    struct NotSeatedRow: Identifiable, Equatable {
        let member: ClubMember
        /// "Novice · Stroke side".
        let detail: String
        /// "Going", or why they can't make it; nil without answers to show (a saved boat).
        let answer: String?
        /// Their predicted 2k ("6:40"), if any.
        let time: String?
        var id: UUID { member.id }
    }

    /// Who could still go in this boat: not seated in it nor in another boat of the session, and, when
    /// the session has answers, said they can make it. Fastest predicted 2k first.
    var notSeated: [NotSeatedRow] {
        let seated = Set(seats.values)
        let open = members.filter { member in
            !seated.contains(member.id) && otherBoats[member.id] == nil && cant[member.id] == nil
                && (available.map { $0.contains(member.id) } ?? true)
        }
        return CrewRules.unseatedOrder(open, predictions: predictions).map { member in
            NotSeatedRow(member: member, detail: shortDetail(member), answer: available == nil ? nil : "Going",
                         time: rosterInfo[member.id]?.prediction)
        }
    }

    /// Those who said they can't make it and aren't seated here, with their reason: shown faded, never seated.
    var cantMakeIt: [NotSeatedRow] {
        let seated = Set(seats.values)
        let people = members.filter { cant.keys.contains($0.id) && !seated.contains($0.id) }
        return CrewRules.unseatedOrder(people, predictions: predictions).map { member in
            let reason = cant[member.id].flatMap { $0 }
            return NotSeatedRow(member: member, detail: shortDetail(member),
                                answer: "Can’t make it" + (reason.map { " · “\($0)”" } ?? ""),
                                time: rosterInfo[member.id]?.prediction)
        }
    }

    /// "Novice · Stroke side".
    private func shortDetail(_ member: ClubMember) -> String {
        var parts: [String] = []
        if let info = rosterInfo[member.id] { parts.append(info.category.rawValue.capitalized) }
        if let side = member.side { parts.append(side == .both ? "Both sides" : side.label) }
        return parts.joined(separator: " · ")
    }

    /// "Novice · Stroke side · 2k pred. 7:01".
    private func detail(_ member: ClubMember) -> String {
        var parts: [String] = []
        if let info = rosterInfo[member.id] { parts.append(info.category.rawValue.capitalized) }
        if let side = member.side { parts.append(side == .both ? "Both sides" : side.label) }
        if let prediction = rosterInfo[member.id]?.prediction { parts.append("2k pred. \(prediction)") }
        return parts.joined(separator: " · ")
    }

    var problem: String? {
        if name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { return "Give the boat a name." }
        return nil
    }

    /// What a load fetched, applied in one go by `apply`.
    struct Fetched {
        var members: [ClubMember]
        var roster: [UUID: (category: RowerCategory, prediction: String?, predictionSeconds: Double?)] = [:]
        var session: WaterSession?
        var otherBoats: [UUID: String] = [:]
        var availability: (available: Set<UUID>, cant: [UUID: String?])?
        var boat: (name: String, setup: BoatSetup, seats: [BoatSeat], colour: String?, keepSaved: Bool?)?
    }

    /// Fetches the boat and its roster, then applies everything at once, so a failed load changes
    /// nothing (the draft, its unsaved state and who can be dropped stay as they were). True when it
    /// loaded.
    @discardableResult
    func load() async -> Bool {
        isLoading = true
        defer { isLoading = false }
        do {
            async let membersTask = CalendarService.members()
            async let rosterTask = try? CoachingService.roster()
            let (members, roster) = try await (membersTask, rosterTask)
            var fetched = Fetched(members: members, roster: rosterInfo)
            for rower in roster?.rowers ?? [] {
                let seconds = rower.prediction?.predictedTotalTimeSeconds
                fetched.roster[rower.id] = (rower.category, Self.predictedTime(seconds), seconds)
            }
            switch mode {
            case .session(let sessionId, let boatId):
                let session = try await BoatService.session(sessionId)
                fetched.session = session
                let boats = try await BoatService.boats(ofSessions: [sessionId])
                for boat in boats where boat.id != boatId {
                    for seat in boat.seats { fetched.otherBoats[seat.userId] = boat.name }
                }
                if let boat = boats.first(where: { $0.id == boatId }) {
                    fetched.boat = (boat.name, boat.setup, boat.seats, boat.colour, boat.savedBoatId != nil)
                }
                fetched.availability = try await BoatService.availability(of: session)
            case .saved(let id):
                if let id {
                    let boat = try await BoatService.savedBoat(id)
                    fetched.boat = (boat.name, boat.setup, boat.seats, boat.colour, nil)
                }
            }
            apply(fetched)
            return true
        } catch {
            errorMessage = "Couldn’t load the boat. \(error.localizedDescription)"
            hasLoaded = true
            return false
        }
    }

    /// Takes what a load fetched, as the server has it: none of it counts as an edit, and the boat is
    /// clean afterwards.
    func apply(_ fetched: Fetched) {
        isApplying = true
        members = fetched.members
        rosterInfo = fetched.roster
        if isSessionBoat {
            session = fetched.session
            otherBoats = fetched.otherBoats
            available = fetched.availability?.available
            cant = fetched.availability?.cant ?? [:]
        }
        if let boat = fetched.boat {
            fill(name: boat.name, setup: boat.setup, seats: boat.seats, colour: boat.colour)
            if let keep = boat.keepSaved { keepSaved = keep }
        }
        isApplying = false
        if selectedSeat == nil { selectedSeat = BoatRules.seats(type).first { seats[$0] == nil } }
        stored = current
        isDirty = false
        isReady = true
        errorMessage = nil
        hasLoaded = true
    }

    private func fill(name: String, setup: BoatSetup, seats: [BoatSeat], colour: String?) {
        self.name = name
        self.colour = BoatPalette.normalised(colour)
        self.type = setup.type
        self.rigging = setup.rigging
        self.sides = setup.sides
        self.seats = Dictionary(seats.map { ($0.seat, $0.userId) }, uniquingKeysWith: { first, _ in first })
    }

    /// Seats `person` in the chosen seat; someone already in this boat swaps places with whoever
    /// was there. Then the next empty seat is chosen.
    func choose(_ person: UUID) {
        guard let seat = selectedSeat else { return }
        let previousSeat = seats.first { $0.value == person }?.key
        let displaced = seats[seat]
        seats[seat] = person
        if let previousSeat, previousSeat != seat {
            seats[previousSeat] = displaced
        }
        selectedSeat = BoatRules.seats(type).first { seats[$0] == nil } ?? seat
    }

    /// Drag: `person` goes into `seat`, swapping with whoever was there like `choose`, without
    /// needing a selected seat. Refused for someone who can't be dropped.
    func place(_ person: UUID, at seat: Int) {
        guard canDrop(person), BoatRules.seats(type).contains(seat), seats[seat] != person else { return }
        let previousSeat = seats.first { $0.value == person }?.key
        let displaced = seats[seat]
        seats[seat] = person
        if let previousSeat, previousSeat != seat {
            seats[previousSeat] = displaced
        }
    }

    /// A drop on `seat`: a rower from the list is placed; a seat swaps only when it came from this boat.
    @discardableResult
    func drop(_ item: CrewDragItem, onSeat seat: Int) -> Bool {
        switch item.source {
        case .seat(let boat, let from):
            guard boat == boatKey, BoatRules.seats(type).contains(from), BoatRules.seats(type).contains(seat) else { return false }
            swap(from, seat)
            return true
        case .person(let person):
            guard canDrop(person) else { return false }
            place(person, at: seat)
            return true
        }
    }

    /// Takes `person` out of their seat.
    func remove(_ person: UUID) {
        guard let seat = seats.first(where: { $0.value == person })?.key else { return }
        seats[seat] = nil
    }

    // MARK: Moves between boats (the Boats workspace, decision 118)

    /// Where `person` sits in this boat, if anywhere.
    func seat(of person: UUID) -> Int? { seats.first { $0.value == person }?.key }

    /// Said they can't make it to this boat's session: never dropped onto a seat.
    func isCantMakeIt(_ person: UUID) -> Bool { cant.keys.contains(person) }

    /// Puts `person` (or nobody) straight into `seat`, without the drop checks: the workspace uses it
    /// for a move between two boats of one session, after checking the move itself.
    func assign(_ person: UUID?, toSeat seat: Int) {
        guard BoatRules.seats(type).contains(seat) else { return }
        seats[seat] = person
    }

    /// Records that `person` now sits in the boat called `boatName` (nil: in no other boat), so the
    /// picker and `canDrop` see a move between boats at once. Not a change to this boat.
    func setOtherBoat(_ boatName: String?, for person: UUID) {
        otherBoats[person] = boatName
    }

    /// Writes `target` (seats, details and keep-saved choice) without touching the draft; on success
    /// it is what the server has. The workspace's two-step saves and restores go through here.
    func store(_ target: Stored) async throws {
        try await saver(target.draft, target.keepSaved)
        stored = target
    }

    /// After the workspace's writes: clean when the server now has exactly the draft (an edit made
    /// while saving, or a step that failed, keeps it dirty).
    func markCleanIfStored() {
        if current == stored { isDirty = false }
    }

    func emptySelectedSeat() {
        guard let seat = selectedSeat else { return }
        seats[seat] = nil
    }

    /// Hold and drag: the two seats swap whoever is in them.
    func swap(_ a: Int, _ b: Int) {
        guard a != b else { return }
        let first = seats[a]
        seats[a] = seats[b]
        seats[b] = first
    }

    func save() async -> Bool {
        guard problem == nil else { return false }
        isSaving = true
        defer { isSaving = false }
        let savedRevision = revision
        do {
            try await store(current)
            NotificationCenter.default.post(name: .boatsChanged, object: nil)
            // Edits made while the save was in flight stay unsaved.
            if revision == savedRevision { isDirty = false }
            return true
        } catch {
            errorMessage = "Couldn’t save the boat. \(error.localizedDescription)"
            return false
        }
    }

    private func defaultSave(_ draft: BoatService.BoatDraft, keepSaved: Bool) async throws {
        switch mode {
        case .session(let sessionId, let boatId):
            try await BoatService.saveBoat(id: boatId, session: sessionId, draft, keepSaved: keepSaved)
        case .saved(let id):
            try await BoatService.saveSavedBoat(id: id, draft)
        }
    }

    func delete() async -> Bool {
        isSaving = true
        defer { isSaving = false }
        do {
            switch mode {
            case .session(_, let boatId):
                if let boatId { try await BoatService.deleteBoat(boatId) }
            case .saved(let id):
                if let id { try await BoatService.deleteSavedBoat(id) }
            }
            NotificationCenter.default.post(name: .boatsChanged, object: nil)
            return true
        } catch {
            errorMessage = "Couldn’t delete the boat. \(error.localizedDescription)"
            return false
        }
    }

    /// "7:01" from the Pace Engine's 2k time in seconds.
    static func predictedTime(_ seconds: Double?) -> String? {
        guard let seconds else { return nil }
        let whole = Int(seconds.rounded())
        return String(format: "%d:%02d", whole / 60, whole % 60)
    }
}
