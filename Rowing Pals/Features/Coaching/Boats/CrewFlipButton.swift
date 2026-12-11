//
//  CrewFlipButton.swift
//  Rowing Pals
//

import SwiftUI

/// ⇄ beside an oar: moves this seat's oar to the other side (custom rigging, decision 74). On the
/// phone's crew card and the wide screen's band.
struct CrewFlipButton: View {
    let viewModel: CrewBoatViewModel
    let seat: Int

    var body: some View {
        Button {
            viewModel.flip(seat)
        } label: {
            Text("⇄")
                .textStyle(Typography.chip)
                .foregroundStyle(Tokens.Accent.brand)
                .frame(width: Tokens.Boat.flipButton, height: Tokens.Boat.flipButton)
                .background(Circle().fill(Tokens.Surface.card))
                .background(Circle().fill(Tokens.Accent.brandSoft))
                .overlay { Circle().strokeBorder(Tokens.Accent.brand, lineWidth: 1) }
                .frame(width: Tokens.Size.minTap, height: Tokens.Size.minTap)
                .contentShape(Circle())
        }
        .buttonStyle(IconPressStyle())
        .accessibilityLabel("Move \(BoatRules.seatName(seat, type: viewModel.type).lowercased())'s oar to \(viewModel.side(of: seat) == .stroke ? "bow" : "stroke") side")
    }
}
