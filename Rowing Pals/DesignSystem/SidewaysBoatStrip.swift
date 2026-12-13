//
//  SidewaysBoatStrip.swift
//  Rowing Pals
//

import SwiftUI

/// A boat on its side and scrolling sideways (decision 82): the race-graphic boat to scale on open
/// water (`RaceBoatDrawing`, decision 113) in a panel with rounded corners. A boat longer than the
/// card (an eight) opens centred on the viewer's seat and shows a thin bar for where you are along
/// it, and a boat that fits sits in the middle of the water. With names (the rower's Feed, the
/// Boats tab, saved boats, a session's boats) the crew's tags are under the boat; when crewing it's
/// drawn larger and the screen lays its seat buttons under the water and over the boat (decision 88).
struct SidewaysBoatStrip<Overlay: View>: View {
    let setup: BoatSetup
    /// First names by seat (0 is the cox).
    let names: [Int: String]
    var mySeat: Int?
    /// "#RRGGBB" for the hull (decision 87).
    var colour: String?
    var crewing = false
    var selectedSeat: Int?
    /// Crewing: each seated rower's predicted 2k, shown under their name on the seat buttons, and a
    /// scale that overrides the crewing one so the unfolded iPhone Duo draws the boat bigger (decision 118).
    var times: [Int: String] = [:]
    var pointsPerMetre: CGFloat?
    /// Drawn over the boat and the space under it, in the drawing's own coordinates (the crewing
    /// screen's buttons).
    @ViewBuilder var overlay: (RaceBoatDrawing) -> Overlay

    /// Where the strip is scrolled to, how long the boat is and how wide the card is.
    private struct Geometry: Equatable {
        var offset: CGFloat = 0
        var content: CGFloat = 0
        var container: CGFloat = 0
        var overflows: Bool { content > container + 1 }
        var scrollable: CGFloat { max(content - container, 0) }
    }

    @State private var geometry = Geometry()
    @State private var position = ScrollPosition(edge: .leading)
    @State private var hasCentred = false

    var body: some View {
        let drawing = RaceBoatDrawing(setup: setup, names: names, highlightedSeat: mySeat, colour: colour,
                                      minWidth: geometry.container, crewing: crewing, selectedSeat: selectedSeat,
                                      times: times, pointsPerMetre: pointsPerMetre)
        let below = crewing ? drawing.crewButtonsHeight : 0
        return VStack(spacing: Tokens.Spacing.tight / 2) {
            ScrollView(.horizontal) {
                ZStack(alignment: .topLeading) {
                    drawing
                    overlay(drawing)
                }
                .frame(width: drawing.width, height: drawing.height + below, alignment: .topLeading)
            }
            .frame(height: drawing.height + below)
            // The water is a panel with rounded corners that stays put as the boat scrolls; under it,
            // when crewing, the seat buttons scroll with the boat.
            .mask {
                VStack(spacing: 0) {
                    RoundedRectangle(cornerRadius: Tokens.Boat.Race.corner, style: .continuous)
                        .frame(height: drawing.height)
                    Rectangle()
                }
            }
            .scrollIndicators(.hidden)
            .scrollPosition($position)
            .scrollBounceBehavior(.basedOnSize, axes: .horizontal)
            .onScrollGeometryChange(for: Geometry.self) { scroll in
                Geometry(offset: scroll.contentOffset.x, content: scroll.contentSize.width, container: scroll.containerSize.width)
            } action: { _, new in
                geometry = new
                centre(on: (mySeat ?? selectedSeat).flatMap { drawing.centre(ofSeat: $0) })
            }
            // Crewing doesn't scroll the boat when the next seat is chosen: it stays where the coach
            // left it (user, 2026-11-03).
            if geometry.overflows {
                bar
            }
        }
    }

    /// Opens once with the viewer's seat (when crewing, the seat being chosen for) in the middle, as
    /// near as the ends allow.
    private func centre(on x: CGFloat?) {
        guard !hasCentred, geometry.container > 0, geometry.content > geometry.container / 2 else { return }
        hasCentred = true
        guard geometry.overflows, let x else { return }
        position.scrollTo(x: min(max(x - geometry.container / 2, 0), geometry.scrollable))
    }

    /// A thin track with a thumb for the part of the boat on screen.
    private var bar: some View {
        GeometryReader { proxy in
            let track = proxy.size.width
            let thumb = track * geometry.container / max(geometry.content, 1)
            let x = geometry.scrollable > 0 ? (geometry.offset / geometry.scrollable) * (track - thumb) : 0
            ZStack(alignment: .leading) {
                Capsule().fill(Tokens.Surface.raised)
                Capsule().fill(Tokens.Ink.secondary)
                    .frame(width: thumb)
                    .offset(x: min(max(x, 0), track - thumb))
            }
        }
        .frame(height: Tokens.Boat.sidewaysBarHeight)
        .accessibilityHidden(true)
    }
}

extension SidewaysBoatStrip where Overlay == EmptyView {
    /// A boat with its crew's names under the seats.
    init(setup: BoatSetup, names: [Int: String], mySeat: Int? = nil, colour: String? = nil) {
        self.init(setup: setup, names: names, mySeat: mySeat, colour: colour) { _ in EmptyView() }
    }
}
