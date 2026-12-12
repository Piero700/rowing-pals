//
//  CrewRules.swift
//  Rowing Pals
//

import SwiftUI

/// The sums behind crewing a boat (decision 118): each seat's predicted 2k, and the scale
/// that draws the boat bigger beside the boats list on the unfolded iPhone Duo. Lives with the Boats
/// feature because the scale needs the drawing's tokens.
enum CrewRules {
    /// Each seated rower's predicted 2k ("7:01") by seat; a rower with no prediction has none.
    static func seatTimes(seats: [Int: UUID], predictions: [UUID: Double]) -> [Int: String] {
        seats.compactMapValues { person in CrewBoatViewModel.predictedTime(predictions[person]) }
    }

    /// The scale (points per metre) that makes the crewing drawing fill `width`, never below the
    /// phone's crewing scale and never past the cap (a pair is centred, not stretched).
    static func fittedPointsPerMetre(width: CGFloat, type: BoatType) -> CGFloat {
        let low = Tokens.Boat.Race.crewPointsPerMetre
        let high = Tokens.Wide.crewPointsPerMetreMax
        // The drawing's width is linear in the scale: water at both ends + the hull's metres × scale.
        let one = RaceBoatGeometry(type: type, pointsPerMetre: 1).boatWidth
        let two = RaceBoatGeometry(type: type, pointsPerMetre: 2).boatWidth
        let metres = two - one
        guard metres > 0 else { return low }
        let fitted = (width - (one - metres)) / metres
        return min(max(fitted, low), high)
    }
}
