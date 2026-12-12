//
//  FloatingTabRail.swift
//  Rowing Pals
//

import SwiftUI

/// The floating tab bar stood upright for a wide window (user 2026-12-12: "move the navigation bar
/// to the un-used space on the right-hand side of the screen"). On the unfolded iPhone Duo the
/// window keeps an empty safe-area strip down its right-hand side; the rail stands in it, vertically
/// centred: the tabs top to bottom in one glass pill, the Log / + circle below them.
///
/// It behaves as the phone's bar: the selected glass thumb slides (here up and down), tapping the
/// selected tab reports it through `onReselect`, and scrolling down slides the pill out to the
/// right (and stops it taking touches) while Log only shrinks and stays tappable.
///
/// Fills the area it is given, ignoring the trailing safe area so it can measure and use the strip
/// (`TabRailLayout`). The shell moves its content in by any shortfall (`reservesTabRail()`).
struct FloatingTabRail<Tab: Hashable>: View {
    let items: [FloatingTabBar<Tab>.Item]
    @Binding var selection: Tab
    let onReselect: (Tab) -> Void
    let showsLog: Bool
    let logLabel: String
    let onTapLog: () -> Void

    @Environment(FloatingBarVisibility.self) private var visibility
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Namespace private var thumb

    var body: some View {
        GeometryReader { proxy in
            let layout = TabRailLayout(trailingInset: proxy.safeAreaInsets.trailing)
            column(slideOut: layout.stripWidth)
                .position(x: layout.railCentreX(windowWidth: proxy.size.width), y: proxy.size.height / 2)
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
