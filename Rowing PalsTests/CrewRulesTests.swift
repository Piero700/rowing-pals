//
//  CrewRulesTests.swift
//  Rowing PalsTests
//

import Foundation
import SwiftUI
import Testing
@testable import Rowing_Pals

/// Crew averages, seat spacing that fills the unfolded screen, who is offered first, and the crewing
/// view model's drag-to-seat rules (decision 118).
@MainActor
struct CrewRulesTests {
    private func ids(_ count: Int) -> [UUID] { (0..<count).map { _ in UUID() } }

    private func format(_ seconds: Double) -> String {
        let whole = Int(seconds.rounded())
        return String(format: "%d:%02d", whole / 60, whole % 60)
    }

    @Test func averagesSplitBySide() {
        let setup = BoatSetup(type: .coxedFour, rigging: .stroke, sides: nil)
        let people = ids(5)
        let times: [Double] = [400, 410, 420, 430]
        var seats: [Int: UUID] = [0: people[4]]
        var predictions: [UUID: Double] = [:]
        for seat in 1...4 {
            seats[seat] = people[seat - 1]
            predictions[people[seat - 1]] = times[seat - 1]
        }
        // The cox has a prediction too, and must not count.
        predictions[people[4]] = 300
        let result = CrewRules.averages(seats: seats, predictions: predictions, setup: setup)
        #expect(result.crew == "6:55")
        func mean(_ side: RowingSide) -> String {
            let onSide = (1...4).filter { BoatRules.side(ofSeat: $0, setup: setup) == side }.map { times[$0 - 1] }
            return format(onSide.reduce(0, +) / Double(onSide.count))
        }
        #expect(result.bow == mean(.bow))
        #expect(result.stroke == mean(.stroke))
    }

    @Test func noPredictionIsSkipped() {
        let setup = BoatSetup(type: .four, rigging: .stroke, sides: nil)
        let people = ids(3)
        let seats: [Int: UUID] = [1: people[0], 2: people[1], 3: people[2]]
        let result = CrewRules.averages(seats: seats, predictions: [people[0]: 400, people[1]: 420], setup: setup)
        #expect(result.crew == "6:50")
    }

    @Test func emptyCrewShowsDash() {
        let result = CrewRules.averages(seats: [:], predictions: [:], setup: BoatSetup(type: .eight, rigging: .stroke, sides: nil))
        #expect(result == .init(crew: "—", bow: "—", stroke: "—"))
    }

    @Test func eightFillsInnerScreenWithinCap() {
        let s = CrewRules.fittedSpacing(width: 926, type: .eight)
        #expect(s > Tokens.Boat.crewSeatSpacing)
        #expect(s <= Tokens.Wide.crewSeatSpacingMax)
        let layout = SidewaysBoatDrawing.Layout(type: .eight, style: .crewing, spacing: s)
        #expect(abs(layout.width - 926) < 1)
    }

    @Test func pairIsCappedNotStretched() {
        #expect(CrewRules.fittedSpacing(width: 926, type: .pair) == Tokens.Wide.crewSeatSpacingMax)
    }

    @Test func narrowWidthNeverShrinksBelowThePhoneSpacing() {
        #expect(CrewRules.fittedSpacing(width: 300, type: .eight) == Tokens.Boat.crewSeatSpacing)
    }

    @Test func unseatedSortsFastestFirstNoPredictionLast() {
        let a = ClubMember(id: UUID(), displayName: "Zoe Slow")
        let b = ClubMember(id: UUID(), displayName: "Adam Quick")
        let c = ClubMember(id: UUID(), displayName: "Bea Nopred")
        let d = ClubMember(id: UUID(), displayName: "Abe Nopred")
        let order = CrewRules.unseatedOrder([a, c, b, d], predictions: [a.id: 430, b.id: 400])
        #expect(order.map(\.displayName) == ["Adam Quick", "Zoe Slow", "Abe Nopred", "Bea Nopred"])
    }

    // MARK: View model

    private func model(_ members: [ClubMember], predictions: [UUID: Double] = [:],
                       cant: [UUID: String?] = [:], otherBoats: [UUID: String] = [:]) -> CrewBoatViewModel {
        let model = CrewBoatViewModel(mode: .saved(nil))
        model.seed(members: members, predictions: predictions, cant: cant, otherBoats: otherBoats)
        return model
    }

    @Test func placeSwapsWithOccupant() {
        let a = ClubMember(id: UUID(), displayName: "Ann Able")
        let b = ClubMember(id: UUID(), displayName: "Ben Best")
        let c = ClubMember(id: UUID(), displayName: "Cat Cole")
        let model = model([a, b, c])
        model.place(a.id, at: 1)
        model.place(b.id, at: 2)
        model.place(a.id, at: 2)
        #expect(model.seats[2] == a.id)
        #expect(model.seats[1] == b.id)
        model.place(c.id, at: 2)
        #expect(model.seats[2] == c.id)
        #expect(model.seats[1] == b.id)
    }

    @Test func removeEmptiesSeat() {
        let a = ClubMember(id: UUID(), displayName: "Ann Able")
        let model = model([a])
        model.place(a.id, at: 3)
        model.remove(a.id)
        #expect(model.seats[3] == nil)
    }

    @Test func isDirtyAfterPlaceClearedAfterSave() async {
        let a = ClubMember(id: UUID(), displayName: "Ann Able")
        let model = model([a])
        model.name = "M1 four"
        #expect(model.isDirty)
        model.seed(members: [a], predictions: [:], cant: [:], otherBoats: [:])
        #expect(!model.isDirty)
        model.place(a.id, at: 1)
        #expect(model.isDirty)
        var saved: BoatService.BoatDraft?
        model.saver = { draft, _ in saved = draft }
        #expect(await model.save())
        #expect(!model.isDirty)
        #expect(saved?.seats.map(\.seat) == [1])
    }

    @Test func aFailedSaveKeepsTheDraftDirty() async {
        struct Boom: Error {}
        let a = ClubMember(id: UUID(), displayName: "Ann Able")
        let model = model([a])
        model.name = "M1 four"
        model.place(a.id, at: 1)
        model.saver = { _, _ in throw Boom() }
        #expect(await model.save() == false)
        #expect(model.isDirty)
        #expect(model.errorMessage != nil)
    }

    @Test func cantMakeItCannotDrop() {
        let ok = ClubMember(id: UUID(), displayName: "Ann Able")
        let away = ClubMember(id: UUID(), displayName: "Ben Away")
        let elsewhere = ClubMember(id: UUID(), displayName: "Cat Other")
        let model = model([ok, away, elsewhere], cant: [away.id: "Away"], otherBoats: [elsewhere.id: "W1 four"])
        #expect(model.canDrop(ok.id))
        #expect(!model.canDrop(away.id))
        #expect(!model.canDrop(elsewhere.id))
        model.place(away.id, at: 1)
        #expect(model.seats[1] == nil)
    }

    @Test func seatTimesAndAveragesFollowTheSeats() {
        let a = ClubMember(id: UUID(), displayName: "Ann Able")
        let b = ClubMember(id: UUID(), displayName: "Ben Best")
        let model = model([a, b], predictions: [a.id: 421])
        model.place(a.id, at: 1)
        model.place(b.id, at: 2)
        #expect(model.seatTimes == [1: "7:01"])
        #expect(model.crewAverages.crew == "7:01")
    }

    // MARK: Fix round 1

    @Test func aSeatDragFromAnotherBoatIsRefused() {
        let a = ClubMember(id: UUID(), displayName: "Ann Able")
        let b = ClubMember(id: UUID(), displayName: "Ben Best")
        let model = model([a, b])
        model.place(a.id, at: 1)
        model.place(b.id, at: 2)
        let before = model.seats
        #expect(!model.drop(CrewDragItem(source: .seat(boat: UUID().uuidString, seat: 1)), onSeat: 2))
        #expect(model.seats == before)
        #expect(model.drop(CrewDragItem(source: .seat(boat: model.boatKey, seat: 1)), onSeat: 2))
        #expect(model.seats[2] == a.id && model.seats[1] == b.id)
    }

    @Test func aPersonDragIsPlacedUnlessBlocked() {
        let a = ClubMember(id: UUID(), displayName: "Ann Able")
        let away = ClubMember(id: UUID(), displayName: "Ben Away")
        let model = model([a, away], cant: [away.id: nil])
        #expect(model.drop(CrewDragItem(source: .person(a.id)), onSeat: 3))
        #expect(!model.drop(CrewDragItem(source: .person(away.id)), onSeat: 4))
        #expect(model.seats == [3: a.id])
    }

    @Test func dragItemSurvivesCoding() throws {
        let item = CrewDragItem(source: .seat(boat: "x", seat: 2))
        let decoded = try JSONDecoder().decode(CrewDragItem.self, from: JSONEncoder().encode(item))
        #expect(decoded == item)
    }

    @Test func unchangedValuesDoNotDirty() {
        let a = ClubMember(id: UUID(), displayName: "Ann Able")
        let model = model([a])
        model.place(a.id, at: 1)
        model.seed(members: [a], predictions: [:], cant: [:], otherBoats: [:])
        model.place(a.id, at: 1)
        model.name = ""
        model.type = model.type
        model.rigging = model.rigging
        model.colour = nil
        model.keepSaved = true
        model.swap(2, 3)
        #expect(!model.isDirty)
    }

    @Test func eachRealChangeDirties() {
        let a = ClubMember(id: UUID(), displayName: "Ann Able")
        let changes: [(CrewBoatViewModel) -> Void] = [
            { $0.name = "X" }, { $0.type = .eight }, { $0.rigging = .bow }, { $0.colour = "#E5484D" },
            { $0.keepSaved = false }, { $0.place(a.id, at: 1) }
        ]
        for change in changes {
            let model = model([a])
            change(model)
            #expect(model.isDirty)
        }
    }

    @Test func aTypeChangeThatKeepsEverySeatOnlyDirtiesForTheType() {
        let model = model([])
        model.type = .coxedFour   // the type itself changed
        #expect(model.isDirty)
    }

    @Test func editsDuringASaveStayDirty() async {
        let a = ClubMember(id: UUID(), displayName: "Ann Able")
        let model = model([a])
        model.name = "M1 four"
        model.saver = { _, _ in model.place(a.id, at: 1) }
        #expect(await model.save())
        #expect(model.isDirty)
        model.saver = { _, _ in }
        #expect(await model.save())
        #expect(!model.isDirty)
    }

    @Test func timesGrowTheDrawingByOneRow() {
        let plain = SidewaysBoatDrawing.Layout(type: .four, style: .crewing)
        let timed = SidewaysBoatDrawing.Layout(type: .four, style: .crewing, showsTimes: true)
        #expect(timed.height == plain.height + Tokens.Boat.sidewaysTimeRow)
    }
}
