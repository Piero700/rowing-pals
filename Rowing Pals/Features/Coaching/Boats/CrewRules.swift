//
//  CrewRules.swift
//  Rowing Pals
//

import SwiftUI

/// The sums behind crewing a boat (decision 118): each side's average 2k, the seat spacing that
/// fills the unfolded screen, and who is offered first. Lives with the Boats feature because the
/// spacing needs the drawing's tokens.
enum CrewRules {
    /// "6:55" for the crew, the bow-side seats and the stroke-side seats; "—" with nobody to average.
    struct Averages: Equatable {
        let crew: String
        let bow: String
        let stroke: String
    }

    /// Mean predicted 2k of the seated rowers. The cox is left out and rowers with no prediction are
    /// skipped; a side comes from `BoatRules.side` (sculls have none, so those show "—").
    static func averages(seats: [Int: UUID], predictions: [UUID: Double], setup: BoatSetup) -> Averages {
        func mean(_ include: (Int) -> Bool) -> String {
            let values = seats.compactMap { seat, person -> Double? in
                guard seat > 0, include(seat) else { return nil }
                return predictions[person]
            }
            guard !values.isEmpty else { return "—" }
            let whole = Int((values.reduce(0, +) / Double(values.count)).rounded())
            return String(format: "%d:%02d", whole / 60, whole % 60)
        }
        return Averages(crew: mean { _ in true },
                        bow: mean { BoatRules.side(ofSeat: $0, setup: setup) == .bow },
                        stroke: mean { BoatRules.side(ofSeat: $0, setup: setup) == .stroke })
    }

    /// The seat spacing that makes the crewing drawing fill `width`, never below the phone's spacing
    /// and never past the cap (a pair is centred, not stretched).
    static func fittedSpacing(width: CGFloat, type: BoatType) -> CGFloat {
        let low = Tokens.Boat.crewSeatSpacing
        let high = Tokens.Wide.crewSeatSpacingMax
        // The drawing's width is linear in the spacing: base + steps × spacing.
        let one = SidewaysBoatDrawing.Layout(type: type, style: .crewing, spacing: 1).width
        let two = SidewaysBoatDrawing.Layout(type: type, style: .crewing, spacing: 2).width
        let steps = two - one
        guard steps > 0 else { return low }
        let fitted = (width - (one - steps)) / steps
        return min(max(fitted, low), high)
    }

    /// Fastest predicted 2k first, rowers with no prediction last, ties by name.
    static func unseatedOrder(_ people: [ClubMember], predictions: [UUID: Double]) -> [ClubMember] {
        people.sorted { a, b in
            switch (predictions[a.id], predictions[b.id]) {
            case let (x?, y?) where x != y: return x < y
            case (.some, nil): return true
            case (nil, .some): return false
            default: return a.displayName.localizedCaseInsensitiveCompare(b.displayName) == .orderedAscending
            }
        }
    }
}
