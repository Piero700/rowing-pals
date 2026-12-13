//
//  TabBarPlacement.swift
//  Rowing Pals
//

import SwiftUI

/// Where the floating tab bar stands: along the foot of the screen, or upright in the window's
/// right-hand safe-area strip where there is one wide enough (the iPhone Duo, open and folded: user
/// 2026-12-12). Chosen from that strip, never from the device or `LayoutWidth`, so the folded Duo
/// keeps its phone layouts with the bar on the side. Measured by the shell
/// (`measuresTabBarPlacement()`), so the bar and every tab screen's bottom margin agree.
enum TabBarPlacement: Equatable {
    case bottom
    case rail

    /// Room below a tab screen's last row: clear of the bottom bar, or a plain margin with the rail.
    var scrollBottom: CGFloat {
        self == .rail ? Tokens.Wide.scrollBottom : Tokens.Spacing.tabScrollBottom
    }
}

private struct TabBarPlacementKey: EnvironmentKey {
    static let defaultValue: TabBarPlacement = .bottom
}

private struct TabRailStripWidthKey: EnvironmentKey {
    static let defaultValue: CGFloat = 0
}

extension EnvironmentValues {
    var tabBarPlacement: TabBarPlacement {
        get { self[TabBarPlacementKey.self] }
        set { self[TabBarPlacementKey.self] = newValue }
    }

    /// The width of the window's right-hand strip the rail stands in, as the shell measured it.
    var tabRailStripWidth: CGFloat {
        get { self[TabRailStripWidthKey.self] }
        set { self[TabRailStripWidthKey.self] = newValue }
    }
}

/// Reads the window's right-hand strip and passes the placement down.
private struct TabBarPlacementMeasurer: ViewModifier {
    @State private var layout = TabRailLayout(trailingInset: 0)

    func body(content: Content) -> some View {
        content
            .environment(\.tabBarPlacement, layout.placement)
            .environment(\.tabRailStripWidth, layout.stripWidth)
            .onGeometryChange(for: CGFloat.self) { proxy in
                proxy.safeAreaInsets.trailing
            } action: { inset in
                layout = TabRailLayout(trailingInset: inset)
            }
    }
}

extension View {
    /// Apply beside `measuresLayoutWidth()` on a shell, and inside anything presented full screen.
    func measuresTabBarPlacement() -> some View {
        modifier(TabBarPlacementMeasurer())
    }
}
