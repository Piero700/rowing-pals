//
//  CrewRules.swift
//  Rowing Pals
//

import SwiftUI

/// The sums behind crewing a boat (decision 118): each seat's predicted 2k, and the seat spacing
/// that draws the boat bigger beside the boats list on the unfolded iPhone Duo. Lives with the Boats
/// feature because the spacing needs the drawing's tokens.
enum CrewRules {
    /// Each seated rower's predicted 2k ("7:01") by seat; a rower with no prediction has none.
    static func seatTimes(seats: [Int: UUID], predictions: [UUID: Double]) -> [Int: String] {
        seats.compactMapValues { person in CrewBoatViewModel.predictedTime(predictions[person]) }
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
}
