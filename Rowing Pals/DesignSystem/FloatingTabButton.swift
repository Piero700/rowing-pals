//
//  FloatingTabButton.swift
//  Rowing Pals
//

import SwiftUI

/// One tab in the floating bar's glass pill: icon over label, the selected one in brand colour on
/// the stronger glass thumb, which slides between tabs. Shared by the phone's bottom bar
/// (`FloatingTabBar`) and the wide rail (`FloatingTabRail`). It fills the space the pill gives it.
struct FloatingTabButton<Tab: Hashable>: View {
    let item: FloatingTabBar<Tab>.Item
    @Binding var selection: Tab
    let onReselect: (Tab) -> Void
    let thumb: Namespace.ID

    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        let isSelected = item.tab == selection
        Button {
            guard item.tab != selection else {
                onReselect(item.tab)
                return
            }
            if reduceMotion {
                selection = item.tab
            } else {
                withAnimation(Tokens.Motion.thumb) { selection = item.tab }
            }
        } label: {
            VStack(spacing: 2) {
                // The canvas's own icon in its 20 × 20 box, 1.9 stroke (decision 80).
                RPIconView(icon: item.icon)
                Text(item.label)
                    .textStyle(Typography.navLabel)
            }
            .foregroundStyle(isSelected ? Tokens.Accent.brand : Tokens.Ink.secondary)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background {
                if isSelected {
                    Color.clear
                        .glassSurface(in: Capsule(), isSelected: true, usesNativeGlass: false)
                        .matchedGeometryEffect(id: "thumb", in: thumb)
                }
            }
            .contentShape(Capsule())
        }
        .buttonStyle(IconPressStyle())
        // The first-run tour points at each tab by its label (decision 109).
        .tourTarget(.tab(item.label))
        .accessibilityLabel(item.label)
        .accessibilityAddTraits(isSelected ? [.isSelected, .isButton] : .isButton)
    }
}
