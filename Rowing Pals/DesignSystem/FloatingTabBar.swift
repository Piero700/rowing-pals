//
//  FloatingTabBar.swift
//  Rowing Pals
//

import SwiftUI

/// The v3 bottom navigation (docs/design/rowing-pals-v3-spec.md §Layout — Bottom navigation):
/// a glass pill holding the tabs (equal columns, 4 pt padding) and, beside it, a separate circle
/// for Log (or the coach's +), both `Tokens.Size.tabBarHeight` tall and `navSideInset` from the
/// screen sides. Selected item: the stronger glass thumb (sliding) and brand colour.
///
/// Taps never pass through. Every item and the Log button are hittable across their whole
/// shape, and the pill itself swallows taps that land in its padding. Before this, the items
/// used the `.plain` button style, which only answers taps on drawn pixels — a tap between the
/// icon and the label fell through to the feed card underneath and opened a post.
///
/// Tapping the tab that's already selected reports it through `onReselect` (each tab uses it to
/// scroll to the top and refresh, user 2026-10-04).
///
/// Scroll behaviour is unchanged from 2026-09-17 device feedback: scrolling down hides the pill
/// (and stops it taking touches) while the Log button only shrinks and stays tappable.
///
/// It places itself (`TabBarPlacement`): at the foot of the screen, or stood upright in the window's
/// right-hand safe-area strip where there is one (`FloatingTabRail`, the iPhone Duo open and folded,
/// user 2026-12-12). Give it the shell's whole area in an `.overlay`.
struct FloatingTabBar<Tab: Hashable>: View {
    struct Item {
        let tab: Tab
        let label: String
        let icon: RPIcon
    }

    let items: [Item]
    @Binding var selection: Tab
    var onReselect: (Tab) -> Void = { _ in }
    /// False for a coach-only account: no Log button, and the pill sits further in from the
    /// sides (CoachOnlyFeed, decision 34).
    var showsLog = true
    /// What the + does, for VoiceOver: Log workout for a rower, New workout in the coach version.
    var logLabel = "Log workout"
    let onTapLog: () -> Void

    @Environment(FloatingBarVisibility.self) private var visibility
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.tabBarPlacement) private var placement
    @Namespace private var thumb

    var body: some View {
        if placement == .rail {
            // The iPhone Duo, open or folded: the same tabs stood upright in the window's right-hand strip.
            FloatingTabRail(items: items, selection: $selection, onReselect: onReselect,
                            showsLog: showsLog, logLabel: logLabel, onTapLog: onTapLog)
        } else {
            // A full-height stack that runs under the bottom safe area, so the bar's own bottom
            // inset is measured from the screen edge, as in v3. Only the bar itself takes
            // touches; the Spacer passes them through.
            VStack(spacing: 0) {
                Spacer(minLength: 0)
                    .allowsHitTesting(false)
                bar
            }
            .ignoresSafeArea(.container, edges: .bottom)
        }
    }

    private var bar: some View {
        HStack(spacing: Tokens.Size.navGap) {
            pill
                .opacity(visibility.isExpanded ? 1 : 0)
                .scaleEffect(visibility.isExpanded ? 1 : 0.85, anchor: .bottom)
                .allowsHitTesting(visibility.isExpanded)

            if showsLog {
                FloatingLogButton(label: logLabel, action: onTapLog)
                    .scaleEffect(visibility.isExpanded ? 1 : 0.86)
            }
        }
        // While the pill shows, the 4 pt gap between it and Log absorbs taps too, so nothing along
        // the bar reaches the post underneath. Hidden, the pill's area lets taps through.
        .background {
            if visibility.isExpanded {
                Color.clear
                    .contentShape(Rectangle())
                    .onTapGesture {}
            }
        }
        .padding(.horizontal, showsLog ? Tokens.Size.navSideInset : Tokens.Size.navSideInsetNoLog)
        .padding(.bottom, Tokens.Size.navBottomInset)
        .animation(reduceMotion ? nil : .easeOut(duration: 0.3), value: visibility.isExpanded)
    }

    private var pill: some View {
        HStack(spacing: 0) {
            ForEach(items, id: \.tab) { item in
                FloatingTabButton(item: item, selection: $selection, onReselect: onReselect, thumb: thumb)
            }
        }
        .padding(4)
        .frame(height: Tokens.Size.tabBarHeight)
        .glassSurface(in: Capsule())
        // Taps on the pill's own padding stop here instead of reaching the screen below.
        .contentShape(Capsule())
        .onTapGesture {}
    }
}
