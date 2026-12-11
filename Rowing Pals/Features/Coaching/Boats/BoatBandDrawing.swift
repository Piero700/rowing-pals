//
//  BoatBandDrawing.swift
//  Rowing Pals
//

import SwiftUI

/// The chosen boat's crew in the wide band (decision 118), drawn at the spacing that fills `width`:
/// a tap target on every seat, a seat button under it scaled with the spacing, and ⇄ beside each oar
/// for custom rigging. Drops go through the workspace, so a rower can come from Not seated, another
/// seat, or another boat of the same session.
struct BoatBandDrawing: View {
    let editor: CrewBoatViewModel
    let key: BoatKey
    let workspace: BoatsWorkspace
    let width: CGFloat
    /// The how-to line under the boat; off when the band shows it beside the boat instead.
    var showsHint = true

    var body: some View {
        let spacing = CrewRules.fittedSpacing(width: width, type: editor.type)
        let scale = spacing / Tokens.Boat.crewSeatSpacing
        let empty = Set(BoatRules.seats(editor.type).filter { editor.seats[$0] == nil })
        let times = editor.seatTimes
        VStack(alignment: .leading, spacing: Tokens.Spacing.tight) {
            SidewaysBoatStrip(setup: editor.setup, names: [:], colour: editor.colour, style: .crewing,
                              selectedSeat: editor.selectedSeat, emptySeats: empty,
                              times: times, seatSpacing: spacing) { layout in
                ForEach(BoatRules.seatsSternToBow(editor.type), id: \.self) { seat in
                    let x = layout.xs[seat] ?? 0
                    Button {
                        editor.selectedSeat = seat
                    } label: {
                        Color.clear
                            .frame(width: Tokens.Boat.seatTapTarget * scale, height: Tokens.Boat.seatTapTarget * scale)
                            .contentShape(Circle())
                    }
                    .buttonStyle(IconPressStyle())
                    .accessibilityHidden(true)
                    .position(x: x, y: Tokens.Boat.sidewaysHullCentre)
                    // Hung from the top, so a two-line note grows down, away from the blades.
                    let room = layout.height - Tokens.Boat.crewButtonTop
                    CrewSeatButton(viewModel: editor, seat: seat, time: times[seat], scale: scale) { item in
                        workspace.drop(item, on: key, seat: seat)
                    }
                    .frame(width: spacing - Tokens.Boat.crewButtonInset, height: room, alignment: .top)
                    .position(x: x, y: Tokens.Boat.crewButtonTop + room / 2)
                }
                if editor.rigging == .custom && !editor.type.isSculling {
                    ForEach(1...editor.type.rowers, id: \.self) { seat in
                        let up = editor.side(of: seat) == .stroke
                        let pin = Tokens.Boat.sidewaysHullCentre
                            + (up ? -1 : 1) * (Tokens.Boat.sidewaysHullHalfWidth + Tokens.Boat.sidewaysRiggerReach)
                        CrewFlipButton(viewModel: editor, seat: seat)
                            .position(x: (layout.xs[seat] ?? 0) - Tokens.Boat.flipButtonOffset, y: pin)
                    }
                }
            }
            .disabled(workspace.isSaving)
            if showsHint {
                Text(Self.hint(isSculling: editor.type.isSculling))
                    .textStyle(Typography.statLabel)
                    .foregroundStyle(Tokens.Ink.secondary)
                    .fixedSize(horizontal: false, vertical: true)
                    .guidance()
            }
        }
    }

    /// How to crew the boat, and for sweep boats which oars are which.
    static func hint(isSculling: Bool) -> String {
        (isSculling ? "" : "Stroke side’s oars are above the boat, bow side’s below. ")
            + "Tap a seat, then a rower, or drag a rower onto a seat."
    }
}
