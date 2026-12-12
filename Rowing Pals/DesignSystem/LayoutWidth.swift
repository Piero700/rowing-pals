//
//  LayoutWidth.swift
//  Rowing Pals
//

import SwiftUI

/// Whether the window is wide enough for the two-pane layouts (decision 118): the unfolded
/// iPhone Duo's inner screen. Measured from the window's own width, never from the device,
/// idiom, orientation or size class, so it follows a fold or unfold while the app runs.
enum LayoutWidth: Equatable {
    case compact
    case wide

    init(width: CGFloat) {
        self = width >= Tokens.Wide.breakpoint ? .wide : .compact
    }

    /// Room below a tab screen's last row: clear of the phone's bottom bar, or a plain margin when
    /// wide, where the bar stands in the right-hand strip instead (user 2026-12-12).
    var tabScrollBottom: CGFloat {
        self == .wide ? Tokens.Wide.scrollBottom : Tokens.Spacing.tabScrollBottom
    }
}

private struct LayoutWidthKey: EnvironmentKey {
    static let defaultValue: LayoutWidth = .compact
}

extension EnvironmentValues {
    var layoutWidth: LayoutWidth {
        get { self[LayoutWidthKey.self] }
        set { self[LayoutWidthKey.self] = newValue }
    }
}

/// Measures the width it is given and passes it down as `layoutWidth`.
private struct LayoutWidthMeasurer: ViewModifier {
    @State private var layoutWidth: LayoutWidth = .compact

    func body(content: Content) -> some View {
        content
            .environment(\.layoutWidth, layoutWidth)
            .onGeometryChange(for: CGFloat.self) { proxy in
                proxy.size.width
            } action: { width in
                layoutWidth = LayoutWidth(width: width)
            }
    }
}

extension View {
    /// Apply to the outermost view of a shell, and again inside anything presented as a
    /// `fullScreenCover`, which does not inherit custom environment values.
    func measuresLayoutWidth() -> some View {
        modifier(LayoutWidthMeasurer())
    }
}
