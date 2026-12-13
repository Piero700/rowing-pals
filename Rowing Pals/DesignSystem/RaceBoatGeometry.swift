//
//  RaceBoatGeometry.swift
//  Rowing Pals
//

import SwiftUI

/// Where everything in a race-graphic boat goes (decision 113), worked out from the real shell:
/// its length and beam, how far apart the seats are, and whether it carries a cox. Every boat is
/// drawn at one scale (`Tokens.Boat.Race.pointsPerMetre`; the crewing screen's larger
/// `crewPointsPerMetre`, so each seat has room for a finger), so an eight is longer than a four. The
/// crew sits in the middle: the bow deck is a little longer (15%) than the stern part behind the
/// cockpit, and in a coxed boat the stern part holds the cox, so both ends are the same length.
struct RaceBoatGeometry {
    let type: BoatType
    /// The hull's length and half its drawn width.
    let length: CGFloat
    let halfBeam: CGFloat
    /// Each seat's pin along the hull from the stern, in points (0 is the cox).
    let seats: [Int: CGFloat]
    /// The pin out from the centre line; the oar outboard and inboard of the pin; the blade.
    let pinOffset: CGFloat
    let outboard: CGFloat
    let inboard: CGFloat
    let bladeLength: CGFloat
    /// How much the crew and lines are scaled from the eight-sized defaults.
    let scale: CGFloat
    /// The hull's centre line from the top of the panel.
    let centreY: CGFloat
    /// Points per metre of real boat.
    let ppm: CGFloat

    /// The cockpit runs from this far sternwards of stroke's pin to this far bowwards of bow's pin.
    private static let cockpitSternward = 1.05
    private static let cockpitBowward = 0.45
    private static let breakwater = 0.3
    /// The cox sits this far sternwards of where the cockpit starts.
    private static let coxBack = 0.9
    /// The bow deck over the stern part, in a boat without a cox.
    private static let bowDeckShare = 1.15

    init(type: BoatType, pointsPerMetre ppm: CGFloat = Tokens.Boat.Race.pointsPerMetre) {
        self.type = type
        self.ppm = ppm
        let shell = Self.shell(type)
        let rowers = type.rowers
        let span = Double(rowers - 1) * shell.gap + Self.cockpitSternward + Self.cockpitBowward + Self.breakwater
        let rest = shell.length - span
        let sternPart = type.isCoxed ? rest / 2 : rest / (1 + Self.bowDeckShare)
        let stroke = sternPart + Self.cockpitSternward
        var seats: [Int: CGFloat] = [:]
        for index in 0..<rowers {
            seats[rowers - index] = CGFloat(stroke + shell.gap * Double(index)) * ppm
        }
        if type.isCoxed {
            seats[0] = CGFloat(sternPart - Self.coxBack) * ppm
        }
        self.seats = seats
        length = CGFloat(shell.length) * ppm
        halfBeam = CGFloat(shell.beam) / 2 * ppm * Tokens.Boat.Race.beamExaggeration
        pinOffset = max(halfBeam + Tokens.Boat.Race.pinPastHull, Tokens.Boat.Race.pinOut * ppm)
        let sculls = type.isSculling
        outboard = CGFloat(sculls ? 2.0 : 2.6) * ppm
        inboard = CGFloat(sculls ? 0.88 : 1.15) * ppm
        bladeLength = CGFloat(sculls ? 0.45 : 0.55) * ppm
        scale = ppm / Tokens.Boat.Race.figureScaleBase
        let reach = (outboard + bladeLength) * CGFloat(cos(Tokens.Boat.Race.catchAngle * .pi / 180))
        centreY = Tokens.Boat.Race.topWater + pinOffset + reach
    }

    /// The boat with water at both ends: the drawing is at least this wide.
    var boatWidth: CGFloat { length + Tokens.Boat.Race.margin * 2 }

    /// The panel's height down to the bottom of the water: under the blades, or under the tags.
    func height(tagRows: Int) -> CGFloat {
        guard tagRows > 0 else { return centreY * 2 - Tokens.Boat.Race.topWater / 2 }
        return tagTop + CGFloat(tagRows - 1) * Tokens.Boat.Race.tagRowStep + Tokens.Boat.Race.tagHeight
            + Tokens.Boat.Race.tagBottomWater
    }

    /// The first row of tags, just under the lower blades.
    var tagTop: CGFloat { centreY * 2 - Tokens.Boat.Race.tagGap }

    /// Tag rows for a crew: three for fives and eights, two for pairs and fours, one for a single.
    static func tagRows(crew: Int) -> Int {
        crew >= 5 ? 3 : (crew >= 2 ? 2 : 1)
    }

    /// The cockpit's ends along the hull, from the stern, in points.
    var cockpit: ClosedRange<CGFloat> {
        let pins = (1...type.rowers).compactMap { seats[$0] }
        let low = (pins.min() ?? 0) - CGFloat(Self.cockpitSternward) * ppm
        let high = (pins.max() ?? 0) + CGFloat(Self.cockpitBowward) * ppm
        return low...high
    }

    /// The breakwater's point, bowwards of the cockpit.
    var breakwaterTip: CGFloat { cockpit.upperBound + CGFloat(Self.breakwater) * ppm }

    /// The real shell in metres: overall length, beam, and seat spacing.
    private static func shell(_ type: BoatType) -> (length: Double, beam: Double, gap: Double) {
        switch type {
        case .single: (8.2, 0.28, 0)
        case .double, .pair: (9.9, 0.38, 1.5)
        case .four, .quad: (13.2, 0.48, 1.45)
        case .coxedFour, .coxedQuad: (13.7, 0.48, 1.45)
        case .eight: (17.7, 0.58, 1.35)
        }
    }
}
