//
//  FloatingLogButton.swift
//  Rowing Pals
//

import SwiftUI

/// v4: a solid brand circle with the plus in the on-brand colour and a soft brand glow beneath
/// it — the one filled control in the bar, so Log (or the coach's +) reads as the main action.
/// Shared by the phone's bottom bar and the wide rail.
struct FloatingLogButton: View {
    /// What the + does, for VoiceOver.
    let label: String
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            // 24 with a 2 stroke, as the canvas's Log and + buttons.
            RPIconView(icon: .plus, size: Tokens.Icon.large, weight: 2)
                .foregroundStyle(Tokens.Ink.onBrand)
                .frame(width: Tokens.Size.tabBarHeight, height: Tokens.Size.tabBarHeight)
                .background { Circle().fill(Tokens.Accent.brand) }
                .shadow(color: Tokens.Accent.brand.opacity(0.4), radius: 9, y: 6)
                .contentShape(Circle())
        }
        .buttonStyle(IconPressStyle())
        .tourTarget(.newButton)
        .accessibilityLabel(label)
    }
}
