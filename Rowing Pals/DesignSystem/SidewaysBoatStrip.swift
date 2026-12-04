//
//  SidewaysBoatStrip.swift
//  Rowing Pals
//

import SwiftUI

/// A boat on its side and scrolling sideways (decision 82). With names (the rower's Feed, the Boats
/// tab, saved boats, a session's boats) it's the race-graphic boat to scale on open water
/// (`RaceBoatDrawing`, decision 113) in a panel with rounded corners; a boat longer than the card
/// (an eight) opens centred on the viewer's seat and shows a thin bar for where you are along it,
/// and a boat that fits sits in the middle of the water. The crewing screen keeps the wider drawing
/// with "‹ Stern" and "Bow ›" above it and lays its seat buttons over it (decision 88).
struct SidewaysBoatStrip<Overlay: View>: View {
    let setup: BoatSetup
    /// First names by seat (0 is the cox).
    let names: [Int: String]
    var mySeat: Int?
    /// "#RRGGBB" for the hull (decision 87).
    var colour: String?
    var style: SidewaysBoatDrawing.Style = .names
    var selectedSeat: Int?
    var emptySeats: Set<Int> = []
    /// Drawn over the boat, in the drawing's own coordinates (the crewing screen's buttons).
    @ViewBuilder var overlay: (SidewaysBoatDrawing.Layout) -> Overlay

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
        if style == .names {
            raceBody
        } else {
            crewingBody
        }
    }

    /// The race-graphic boat with its crew's tags, in a rounded panel of water.
    private var raceBody: some View {
        let drawing = RaceBoatDrawing(setup: setup, names: names, highlightedSeat: mySeat, colour: colour,
                                      minWidth: geometry.container)
        return VStack(spacing: Tokens.Spacing.tight / 2) {
            ScrollView(.horizontal) {
                drawing
            }
            .frame(height: drawing.height)
            .background(Tokens.Boat.Race.water)
            .clipShape(RoundedRectangle(cornerRadius: Tokens.Boat.Race.corner, style: .continuous))
            .scrollIndicators(.hidden)
            .scrollPosition($position)
            .scrollBounceBehavior(.basedOnSize, axes: .horizontal)
            .onScrollGeometryChange(for: Geometry.self) { scroll in
                Geometry(offset: scroll.contentOffset.x, content: scroll.contentSize.width, container: scroll.containerSize.width)
            } action: { _, new in
                geometry = new
                centre(on: mySeat.flatMap { drawing.centre(ofSeat: $0) })
            }
            if geometry.overflows {
                bar
            }
        }
    }

    /// The crewing screen's wider boat with its seat buttons over it.
    private var crewingBody: some View {
        let drawing = SidewaysBoatDrawing(setup: setup, names: names, highlightedSeat: mySeat, colour: colour,
                                          selectedSeat: selectedSeat, emptySeats: emptySeats, style: style)
        let layout = drawing.layout
        return VStack(spacing: Tokens.Spacing.tight / 2) {
            HStack {
                BoatEndLabel(text: "‹ Stern")
                Spacer(minLength: 0)
                BoatEndLabel(text: "Bow ›")
            }
            ScrollView(.horizontal) {
                ZStack(alignment: .topLeading) {
                    drawing
                    overlay(layout)
                }
                .frame(width: layout.width, height: layout.height, alignment: .topLeading)
                // A boat that fits sits in the middle of the card.
                .frame(minWidth: geometry.container)
            }
            .scrollIndicators(.hidden)
            .scrollPosition($position)
            .scrollBounceBehavior(.basedOnSize, axes: .horizontal)
            .onScrollGeometryChange(for: Geometry.self) { scroll in
                Geometry(offset: scroll.contentOffset.x, content: scroll.contentSize.width, container: scroll.containerSize.width)
            } action: { _, new in
                geometry = new
                centre(on: (mySeat ?? selectedSeat).flatMap { layout.xs[$0] })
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
