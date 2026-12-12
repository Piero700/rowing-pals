//
//  ProfileWideLayout.swift
//  Rowing Pals
//

import SwiftUI

/// The wide Profile's two columns (decision 118). The left column (`Tokens.Wide.profileLeftWidth`) is
/// pinned: as tall as the window and never scrolling, so its chart always fits. The right column scrolls
/// on its own, and is at least as tall as the window so the recent posts can fill it. Both keep their foot
/// clear of the floating tab bar.
struct ProfileWideLayout<Left: View, Right: View>: View {
    /// The tab bar along the bottom or on the right decides the room left below the last row.
    @Environment(\.tabBarPlacement) private var tabBarPlacement
    private let left: Left
    private let right: Right

    /// The right column's visible height.
    @State private var viewportHeight: CGFloat = 0
    @State private var leftViewportHeight: CGFloat = 0

    init(@ViewBuilder left: () -> Left, @ViewBuilder right: () -> Right) {
        self.left = left()
        self.right = right()
    }

    var body: some View {
        HStack(alignment: .top, spacing: Tokens.Wide.paneGap) {
            // Pinned at normal sizes; scrolls only when its content is taller than the window
            // (large Dynamic Type, a long name).
            ScrollView {
                left
                    .padding(.bottom, tabBarPlacement.scrollBottom)
                    .frame(minHeight: leftViewportHeight, alignment: .top)
            }
            .scrollIndicators(.hidden)
            .scrollBounceBehavior(.basedOnSize)
            .frame(width: Tokens.Wide.profileLeftWidth)
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { leftViewportHeight = $0 }
            ScrollView {
                right
                    .padding(.bottom, tabBarPlacement.scrollBottom)
                    .frame(minHeight: viewportHeight, alignment: .top)
            }
            .scrollIndicators(.hidden)
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { viewportHeight = $0 }
        }
    }
}
