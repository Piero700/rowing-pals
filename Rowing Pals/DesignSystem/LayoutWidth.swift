//
//  LayoutWidth.swift
//  Rowing Pals
//

import SwiftUI

/// Whether the window is wide enough for the two-pane layouts (decision 118): the unfolded
/// iPhone Duo's inner screen. Measured from the window itself, never from the device, idiom,
/// orientation or size class, so it follows a fold or unfold while the app runs.
///
/// Wide needs both the width and the Duo's empty right-hand strip (the one the tab rail stands in,
/// `TabRailLayout`): an ordinary iPhone on its side is as wide, but is a conventional phone and keeps
/// the phone's layouts (user 2026-12-12).
enum LayoutWidth: Equatable {
    case compact
    case wide

    init(width: CGFloat, trailingInset: CGFloat) {
        let hasRailStrip = TabRailLayout(trailingInset: trailingInset).placement == .rail
        self = width >= Tokens.Wide.breakpoint && hasRailStrip ? .wide : .compact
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

/// Measures the width it is given and the window's right-hand strip, and passes `layoutWidth` down.
private struct LayoutWidthMeasurer: ViewModifier {
    @State private var width: CGFloat = 0
    @State private var trailingInset: CGFloat = 0

    func body(content: Content) -> some View {
        content
            .environment(\.layoutWidth, LayoutWidth(width: width, trailingInset: trailingInset))
            .onGeometryChange(for: CGFloat.self) { proxy in
                proxy.size.width
            } action: { newWidth in
                width = newWidth
            }
            .onGeometryChange(for: CGFloat.self) { proxy in
                proxy.safeAreaInsets.trailing
            } action: { inset in
                trailingInset = inset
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
