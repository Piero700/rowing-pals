//
//  FloatingTabRail.swift
//  Rowing Pals
//

import SwiftUI

/// The floating tab bar stood upright (user 2026-12-12: "move the navigation bar to the un-used space
/// on the right-hand side of the screen", then "do it on the side when closed also"). The iPhone Duo
/// keeps an empty safe-area strip down the window's right-hand side, open and folded; the rail stands
/// in it, vertically centred: the tabs top to bottom in one glass pill, the Log / + circle below them.
///
/// It behaves as the phone's bar: the selected glass thumb slides (here up and down), tapping the
/// selected tab reports it through `onReselect`, and scrolling down slides the pill out to the
/// right (and stops it taking touches) while Log only shrinks and stays tappable.
///
/// Fills the area it is given, ignoring the trailing safe area so it can use the strip the shell
/// measured (`TabRailLayout`, `tabRailStripWidth`). `FloatingTabBar` shows it only where that strip holds it (`TabBarPlacement`),
/// so the content, which keeps to the safe area, never runs under it.
struct FloatingTabRail<Tab: Hashable>: View {
    let items: [FloatingTabBar<Tab>.Item]
    @Binding var selection: Tab
    let onReselect: (Tab) -> Void
    let showsLog: Bool
    let logLabel: String
    let onTapLog: () -> Void

    @Environment(FloatingBarVisibility.self) private var visibility
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.tabRailStripWidth) private var strip
    @Namespace private var thumb

    var body: some View {
        // Out to the window's edges, so the column, as wide as the strip, ends at the right-hand
        // edge and stands in the strip, centred top to bottom. (A reader, so the scroll state is
        // only read once the rail is on screen.)
        GeometryReader { _ in
            column(slideOut: strip)
                .frame(width: strip)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .trailing)
        }
        .ignoresSafeArea(.container, edges: [.trailing, .vertical])
    }

    private func column(slideOut: CGFloat) -> some View {
        VStack(spacing: Tokens.Size.navGap) {
            pill
                .offset(x: visibility.isExpanded ? 0 : slideOut)
                .opacity(visibility.isExpanded ? 1 : 0)
                .allowsHitTesting(visibility.isExpanded)

            if showsLog {
                FloatingLogButton(label: logLabel, action: onTapLog)
                    .scaleEffect(visibility.isExpanded ? 1 : 0.86)
            }
        }
        // While the pill shows, the gap between it and Log absorbs taps too, so nothing along the
        // rail reaches the pane underneath. Hidden, the pill's area lets taps through.
        .background {
            if visibility.isExpanded {
                Color.clear
                    .contentShape(Rectangle())
                    .onTapGesture {}
            }
        }
        // Inside the reader, so building the rail reads no environment until it is on screen.
        .animation(reduceMotion ? nil : .easeOut(duration: 0.3), value: visibility.isExpanded)
    }

    private var pill: some View {
        VStack(spacing: 0) {
            ForEach(items, id: \.tab) { item in
                FloatingTabButton(item: item, selection: $selection, onReselect: onReselect, thumb: thumb)
                    .frame(height: Tokens.Wide.railItemHeight)
            }
        }
        .padding(4)
        .frame(width: Tokens.Wide.railWidth)
        .glassSurface(in: Capsule())
        // Taps on the pill's own padding stop here instead of reaching the screen below.
        .contentShape(Capsule())
        .onTapGesture {}
    }
}
