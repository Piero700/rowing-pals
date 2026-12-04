//
//  RaceBoatDrawing.swift
//  Rowing Pals
//

import SwiftUI

/// A boat drawn top down like the World Rowing race graphics (decision 113, canvas board "Boats
/// like the World Rowing race graphics · option A to scale"): on open water between buoy lines, the
/// stern on the left trailing its wake and the bow ball on the right, every boat to scale with the
/// single's slender hull (`RaceBoatGeometry`), the crew at the catch with their oars, blades and
/// kit in the coach's colour for the boat (decision 87), and an athlete tag under each rower — the
/// seat's number (C for the cox) and their name — in up to three rows so they never touch. Your
/// rower is in brand blue with a ring, and your tag is blue. A single with you in it has no tag.
/// At least `minWidth` wide, with the boat in the middle; `SidewaysBoatStrip` scrolls it.
struct RaceBoatDrawing: View {
    let setup: BoatSetup
    /// First names by seat (0 is the cox).
    let names: [Int: String]
    var highlightedSeat: Int?
    /// "#RRGGBB" for the hull, blades and kit, or nil for the plain boat.
    var colour: String?
    var minWidth: CGFloat = 0

    private var geometry: RaceBoatGeometry { RaceBoatGeometry(type: setup.type) }

    /// Tags under the boat, except for a single that's yours: in a single it's just you.
    private var showsTags: Bool { !(setup.type.rowers == 1 && highlightedSeat == 1) }

    var width: CGFloat { max(geometry.boatWidth, minWidth) }

    var height: CGFloat {
        geometry.height(tagRows: showsTags ? RaceBoatGeometry.tagRows(crew: setup.type.crewSize) : 0)
    }

    /// Where the seat's person is across the drawing, to open the strip on them.
    func centre(ofSeat seat: Int) -> CGFloat? {
        let g = geometry
        guard let pin = g.seats[seat] else { return nil }
        let x = stern(g) + pin
        guard seat != 0 else { return x }
        return x + offsetToRower(g)
    }

    var body: some View {
        let g = geometry
        Canvas { context, size in
            draw(in: &context, size: size, geometry: g)
        }
        .frame(width: width, height: height)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(accessibilityText)
    }

    private func stern(_ g: RaceBoatGeometry) -> CGFloat { (width - g.length) / 2 }

    /// From a seat's pin to the middle of its rower at the catch.
    private func offsetToRower(_ g: RaceBoatGeometry) -> CGFloat {
        let angle = Tokens.Boat.Race.catchAngle * .pi / 180
        return -CGFloat(sin(angle)) * g.inboard + 0.42 * Tokens.Boat.Race.pointsPerMetre + g.scale
    }

    private func draw(in context: inout GraphicsContext, size: CGSize, geometry g: RaceBoatGeometry) {
        typealias R = Tokens.Boat.Race
        let y = g.centreY
        let k = g.scale
        let left = stern(g)
        let right = left + g.length
        let boatColour = BoatPalette.color(colour)

        RaceBoatParts.drawWater(in: &context, size: size)
        RaceBoatParts.drawWake(in: &context, stern: left, y: y)

        // Oars first, so the hull sits over their looms.
        var handles: [Int: [CGPoint]] = [:]
        for seat in 1...setup.type.rowers {
            guard let pin = g.seats[seat] else { continue }
            let x = left + pin
            let sides: [Bool] = setup.type.isSculling
                ? [true, false]
                : [BoatRules.side(ofSeat: seat, setup: setup) == .stroke]
            for up in sides {
                let handle = RaceBoatParts.drawOar(in: &context, x: x, y: y, up: up, geometry: g,
                                                   bladeColour: boatColour ?? R.blade)
                handles[seat, default: []].append(handle)
            }
        }

        // The shell, its sheen, the seams along the decks, the cockpit, breakwater and bow ball.
        let hull = RaceBoatParts.hullPath(left: left, right: right, y: y, half: g.halfBeam)
        context.fill(hull, with: .color(boatColour ?? R.shell))
        context.stroke(hull, with: .color(R.hullEdge), lineWidth: R.hullLine)
        context.fill(RaceBoatParts.hullPath(left: left + g.length * 0.08, right: right - g.length * 0.08,
                                            y: y - g.halfBeam * 0.42, half: g.halfBeam * 0.3),
                     with: .color(R.sheen))
        let cockpit = g.cockpit
        var seams = Path()
        seams.move(to: CGPoint(x: left + 6, y: y))
        seams.addLine(to: CGPoint(x: left + cockpit.lowerBound, y: y))
        seams.move(to: CGPoint(x: left + g.breakwaterTip, y: y))
        seams.addLine(to: CGPoint(x: right - 6, y: y))
        context.stroke(seams, with: .color(R.hullEdge), lineWidth: R.seamLine)
        let well = CGRect(x: left + cockpit.lowerBound, y: y - g.halfBeam * 0.62,
                          width: cockpit.upperBound - cockpit.lowerBound, height: g.halfBeam * 1.24)
        context.fill(Path(roundedRect: well, cornerRadius: g.halfBeam * 0.62), with: .color(R.cockpit))
        var breakwater = Path()
        breakwater.move(to: CGPoint(x: left + cockpit.upperBound + 2, y: y - g.halfBeam * 0.75))
        breakwater.addLine(to: CGPoint(x: left + g.breakwaterTip, y: y))
        breakwater.addLine(to: CGPoint(x: left + cockpit.upperBound + 2, y: y + g.halfBeam * 0.75))
        context.stroke(breakwater, with: .color(R.hullEdge),
                       style: StrokeStyle(lineWidth: R.breakwaterLine, lineJoin: .round))
        if let cox = g.seats[0] {
            let ppm = R.pointsPerMetre
            let seat = CGRect(x: left + cox - 0.45 * ppm, y: y - g.halfBeam * 0.55, width: 0.9 * ppm, height: g.halfBeam * 1.1)
            context.fill(Path(roundedRect: seat, cornerRadius: g.halfBeam * 0.55), with: .color(R.cockpit))
        }
        let ball = R.bowBall * k
        context.fill(Path(ellipseIn: CGRect(x: right - 1.5 - ball, y: y - ball, width: ball * 2, height: ball * 2)),
                     with: .color(R.rigger))

        // The crew: an empty seat has nobody in it.
        var centres: [Int: CGFloat] = [:]
        for (seat, pin) in g.seats where names[seat] != nil {
            let isMine = seat == highlightedSeat
            let kit = isMine ? Tokens.Accent.brand : (boatColour ?? R.kit)
            if seat == 0 {
                RaceBoatParts.drawCox(in: &context, x: left + pin, y: y, kit: kit, isMine: isMine, scale: k)
                centres[seat] = left + pin
            } else {
                centres[seat] = RaceBoatParts.drawRower(in: &context, handles: handles[seat] ?? [], y: y,
                                                        sculls: setup.type.isSculling, kit: kit, isMine: isMine, scale: k)
            }
        }

        guard showsTags else { return }
        let rows = RaceBoatGeometry.tagRows(crew: setup.type.crewSize)
        let order = g.seats.keys.sorted { (g.seats[$0] ?? 0) < (g.seats[$1] ?? 0) }
        for (index, seat) in order.enumerated() {
            let x = centres[seat] ?? left + (g.seats[seat] ?? 0) + (seat == 0 ? 0 : offsetToRower(g))
            let top = g.tagTop + CGFloat(index % rows) * R.tagRowStep
            var leader = Path()
            leader.move(to: CGPoint(x: x, y: y + g.halfBeam + 3))
            leader.addLine(to: CGPoint(x: x, y: top))
            context.stroke(leader, with: .color(R.leader), lineWidth: R.leaderLine)
            RaceBoatParts.drawTag(in: &context, x: x, top: top, mark: seat == 0 ? "C" : "\(seat)",
                                  name: names[seat] ?? "—", isMine: seat == highlightedSeat, bounds: 0...size.width)
        }
    }

    /// "Stern to bow: cox Kate, stroke Piero, seat 7 Tom, … bow Ben. You’re at 3 in this boat."
    private var accessibilityText: String {
        let g = geometry
        let order = g.seats.keys.sorted { (g.seats[$0] ?? 0) < (g.seats[$1] ?? 0) }
        let crew = order.map { seat in
            "\(BoatRules.seatName(seat, type: setup.type).lowercased()) \(names[seat] ?? "empty")"
        }
        let painted = BoatPalette.name(colour).map { "\($0) \(setup.type.label) boat. " } ?? ""
        let mine = highlightedSeat.map { " \(BoatRules.seatPhrase($0, type: setup.type)) this boat." } ?? ""
        return painted + "Stern to bow: " + crew.joined(separator: ", ") + "." + mine
    }
}
