//
//  RaceBoatParts.swift
//  Rowing Pals
//

import SwiftUI

/// The pieces of a race-graphic boat (decision 113), drawn into a `Canvas` by `RaceBoatDrawing`:
/// the water with its buoy lines, the slender hull every boat shares, an oar at the catch with its
/// rigger and blade, a rower seen from above, the cox, and an athlete tag.
enum RaceBoatParts {
    private typealias R = Tokens.Boat.Race

    /// Open water across `size`: faint grid lines and a buoy line along the top and bottom, every
    /// fifth buoy yellow.
    static func drawWater(in context: inout GraphicsContext, size: CGSize) {
        context.fill(Path(CGRect(origin: .zero, size: size)), with: .color(R.water))
        var x = R.gridStart
        while x < size.width {
            var line = Path()
            line.move(to: CGPoint(x: x, y: 0))
            line.addLine(to: CGPoint(x: x, y: size.height))
            context.stroke(line, with: .color(R.grid), lineWidth: 1)
            x += R.gridEvery
        }
        for y in [R.buoyInset, size.height - R.buoyInset] {
            var index = 0
            var bx = R.buoyInset
            while bx < size.width {
                let colour = index % R.buoyMarker == 0 ? R.buoyMarkerColour : R.buoy
                context.fill(Path(ellipseIn: CGRect(x: bx - R.buoyRadius, y: y - R.buoyRadius,
                                                    width: R.buoyRadius * 2, height: R.buoyRadius * 2)),
                             with: .color(colour))
                bx += R.buoyEvery
                index += 1
            }
        }
    }

    /// The hull's outline from `left` to `right`: pointed at both ends, fullest in the middle.
    static func hullPath(left: CGFloat, right: CGFloat, y: CGFloat, half hh: CGFloat) -> Path {
        let length = right - left
        var path = Path()
        path.move(to: CGPoint(x: left, y: y))
        path.addCurve(to: CGPoint(x: left + length * 0.5, y: y - hh),
                      control1: CGPoint(x: left + length * 0.06, y: y - hh * 0.45),
                      control2: CGPoint(x: left + length * 0.25, y: y - hh))
        path.addCurve(to: CGPoint(x: right, y: y),
                      control1: CGPoint(x: left + length * 0.75, y: y - hh),
                      control2: CGPoint(x: right - length * 0.06, y: y - hh * 0.45))
        path.addCurve(to: CGPoint(x: left + length * 0.5, y: y + hh),
                      control1: CGPoint(x: right - length * 0.06, y: y + hh * 0.45),
                      control2: CGPoint(x: left + length * 0.75, y: y + hh))
        path.addCurve(to: CGPoint(x: left, y: y),
                      control1: CGPoint(x: left + length * 0.25, y: y + hh),
                      control2: CGPoint(x: left + length * 0.06, y: y + hh * 0.45))
        path.closeSubpath()
        return path
    }

    /// The wake trailing the stern.
    static func drawWake(in context: inout GraphicsContext, stern: CGFloat, y: CGFloat) {
        var wake = Path()
        wake.move(to: CGPoint(x: stern - 2, y: y - 1.5))
        wake.addLine(to: CGPoint(x: stern - 2 - R.wakeLength, y: y - 1.5 - R.wakeSpread))
        wake.move(to: CGPoint(x: stern - 2, y: y + 1.5))
        wake.addLine(to: CGPoint(x: stern - 2 - R.wakeLength, y: y + 1.5 + R.wakeSpread))
        context.stroke(wake, with: .color(R.wake), style: StrokeStyle(lineWidth: R.wakeLine, lineCap: .round))
    }

    /// One oar at the catch for the seat whose pin is at `x`, above the hull (`up`) or below it: the
    /// splash, the shaft, the blade in `bladeColour`, and the wing rigger. Returns the handle.
    @discardableResult
    static func drawOar(in context: inout GraphicsContext, x: CGFloat, y: CGFloat, up: Bool,
                        geometry g: RaceBoatGeometry, bladeColour: Color) -> CGPoint {
        let side: CGFloat = up ? -1 : 1
        let k = g.scale
        let angle = R.catchAngle * .pi / 180
        let pin = CGPoint(x: x, y: y + side * g.pinOffset)
        let d = CGVector(dx: sin(angle), dy: side * cos(angle))
        let handle = CGPoint(x: pin.x - d.dx * g.inboard, y: pin.y - d.dy * g.inboard)
        let neck = CGPoint(x: pin.x + d.dx * g.outboard, y: pin.y + d.dy * g.outboard)

        let splash = CGPoint(x: neck.x + d.dx * g.bladeLength / 2, y: neck.y + d.dy * g.bladeLength / 2)
        context.fill(Path(ellipseIn: CGRect(x: splash.x - R.puddleWidth * k, y: splash.y - R.puddleHeight * k,
                                            width: R.puddleWidth * 2 * k, height: R.puddleHeight * 2 * k)),
                     with: .color(R.puddle))
        var shaft = Path()
        shaft.move(to: handle)
        shaft.addLine(to: neck)
        context.stroke(shaft, with: .color(R.oar), style: StrokeStyle(lineWidth: R.oarLine * k, lineCap: .round))
        drawBlade(in: &context, neck: neck, direction: d, length: g.bladeLength, colour: bladeColour)

        let ppm = g.ppm
        let gunwale = y + side * g.halfBeam * 0.8
        var rigger = Path()
        rigger.move(to: CGPoint(x: x - 0.55 * ppm, y: gunwale))
        rigger.addLine(to: pin)
        rigger.addLine(to: CGPoint(x: x + 0.25 * ppm, y: gunwale))
        context.stroke(rigger, with: .color(R.rigger), style: StrokeStyle(lineWidth: R.riggerLine * k, lineJoin: .round))
        let r = R.pinRadius * k
        context.fill(Path(ellipseIn: CGRect(x: pin.x - r, y: pin.y - r, width: r * 2, height: r * 2)), with: .color(R.rigger))
        return handle
    }

    /// A cleaver blade from the neck along the shaft, its face to the stern side.
    private static func drawBlade(in context: inout GraphicsContext, neck: CGPoint, direction d: CGVector,
                                  length: CGFloat, colour: Color) {
        var n = CGVector(dx: -d.dy, dy: d.dx)
        if n.dx > 0 { n = CGVector(dx: -n.dx, dy: -n.dy) }
        let k = length / 18
        let outline: [(CGFloat, CGFloat)] = [(0, 0.6), (5, 2.5), (16, 4.3), (18, 2), (18, -2.4), (7, -1.9), (0, -0.8)]
        var blade = Path()
        for (index, (u, v)) in outline.enumerated() {
            let point = CGPoint(x: neck.x + d.dx * u * k + n.dx * v * k, y: neck.y + d.dy * u * k + n.dy * v * k)
            if index == 0 { blade.move(to: point) } else { blade.addLine(to: point) }
        }
        blade.closeSubpath()
        context.fill(blade, with: .color(colour))
        context.stroke(blade, with: .color(R.bladeEdge), style: StrokeStyle(lineWidth: R.bladeEdgeLine, lineJoin: .round))
    }

    /// A rower at the catch facing the stern (left): legs folded under, shoulders forward over the
    /// knees, arms out to the handles (one each side when sculling), and a white cap. Returns where
    /// the rower is centred, for the tag's leader line.
    @discardableResult
    static func drawRower(in context: inout GraphicsContext, handles: [CGPoint], y: CGFloat, sculls: Bool,
                          kit: Color, isMine: Bool, scale k: CGFloat) -> CGFloat {
        let ppm = k * R.figureScaleBase
        let shoulders = (handles.map(\.x).min() ?? 0) + 0.42 * ppm
        let hips = shoulders + 0.45 * ppm
        for dy in [-R.legSpread * k, R.legSpread * k] {
            var leg = Path()
            leg.move(to: CGPoint(x: hips, y: y + dy))
            leg.addLine(to: CGPoint(x: shoulders - 1.5 * k, y: y + dy * 2))
            leg.addLine(to: CGPoint(x: shoulders - 7 * k, y: y + dy))
            context.stroke(leg, with: .color(R.legs),
                           style: StrokeStyle(lineWidth: R.legLine * k, lineCap: .round, lineJoin: .round))
        }
        let first = handles.first ?? .zero
        let targets = sculls ? handles.sorted { $0.y < $1.y } : [first, first]
        for (handle, dy) in zip(targets, [-R.shoulderSpread * k, R.shoulderSpread * k]) {
            var arm = Path()
            arm.move(to: CGPoint(x: shoulders, y: y + dy))
            arm.addLine(to: handle)
            context.stroke(arm, with: .color(kit), style: StrokeStyle(lineWidth: R.armLine * k, lineCap: .round))
        }
        let body = Path(ellipseIn: CGRect(x: shoulders + 3.2 * k - R.bodyWidth * k, y: y - R.bodyLength * k,
                                          width: R.bodyWidth * 2 * k, height: R.bodyLength * 2 * k))
        context.fill(body, with: .color(kit))
        context.stroke(body, with: .color(R.hullEdge), lineWidth: R.figureEdge)
        drawCap(in: &context, centre: CGPoint(x: shoulders - 2.4 * k, y: y), radius: R.headRadius * k)
        let centre = shoulders + 1 * k
        if isMine {
            drawRing(in: &context, centre: CGPoint(x: centre, y: y), scale: k)
        }
        return centre
    }

    /// The cox, sitting low in the stern facing the crew (right).
    static func drawCox(in context: inout GraphicsContext, x: CGFloat, y: CGFloat, kit: Color, isMine: Bool, scale k: CGFloat) {
        let body = Path(ellipseIn: CGRect(x: x - 4.6 * k, y: y - 5 * k, width: 7.2 * k, height: 10 * k))
        context.fill(body, with: .color(kit))
        context.stroke(body, with: .color(R.hullEdge), lineWidth: R.figureEdge)
        drawCap(in: &context, centre: CGPoint(x: x + 3.5 * k, y: y), radius: 3.3 * k)
        if isMine {
            drawRing(in: &context, centre: CGPoint(x: x, y: y), scale: k)
        }
    }

    /// A ring round a person in the boat: yours in brand blue; when crewing, the seat being chosen
    /// for (solid) or an empty seat (dashed) in white.
    static func drawRing(in context: inout GraphicsContext, centre: CGPoint, scale k: CGFloat,
                         colour: Color = Tokens.Accent.brand, lineWidth: CGFloat = R.ringLine, dash: [CGFloat] = []) {
        let r = R.ringRadius * k
        context.stroke(Path(ellipseIn: CGRect(x: centre.x - r, y: centre.y - r, width: r * 2, height: r * 2)),
                       with: .color(colour), style: StrokeStyle(lineWidth: lineWidth, dash: dash))
    }

    private static func drawCap(in context: inout GraphicsContext, centre: CGPoint, radius: CGFloat) {
        let cap = Path(ellipseIn: CGRect(x: centre.x - radius, y: centre.y - radius, width: radius * 2, height: radius * 2))
        context.fill(cap, with: .color(R.cap))
        context.stroke(cap, with: .color(R.hullEdge), lineWidth: R.figureEdge)
    }

    /// An athlete tag centred under `x` at `top`, kept inside `bounds`: the seat's mark in a light
    /// block, then the name in capitals. Yours is brand blue.
    static func drawTag(in context: inout GraphicsContext, x: CGFloat, top: CGFloat, mark: String, name: String,
                        isMine: Bool, bounds: ClosedRange<CGFloat>) {
        let markText = context.resolve(Text(mark)
            .font(.system(size: R.tagMarkFont, weight: .heavy))
            .monospacedDigit()
            .foregroundStyle(R.tagBlockInk))
        let nameText = context.resolve(Text(name.uppercased())
            .font(.system(size: R.tagNameFont, weight: .heavy))
            .tracking(R.tagTracking)
            .monospacedDigit()
            .foregroundStyle(isMine ? Tokens.Ink.onBrand : R.tagInk))
        let nameWidth = nameText.measure(in: CGSize(width: CGFloat.infinity, height: R.tagHeight)).width + R.tagPadding * 2
        let width = R.tagBlock + nameWidth
        let left = min(max(x - width / 2, bounds.lowerBound + R.buoyInset), bounds.upperBound - width - R.buoyInset)
        let box = CGRect(x: left, y: top, width: width, height: R.tagHeight)
        context.fill(Path(roundedRect: box, cornerRadius: R.tagCorner), with: .color(isMine ? Tokens.Accent.brand : R.tag))
        let block = CGRect(x: left, y: top, width: R.tagBlock, height: R.tagHeight)
        context.fill(Path(roundedRect: block, cornerRadius: R.tagCorner), with: .color(R.tagBlockColour))
        context.draw(markText, at: CGPoint(x: block.midX, y: block.midY))
        context.draw(nameText, at: CGPoint(x: left + R.tagBlock + nameWidth / 2, y: box.midY))
    }
}
