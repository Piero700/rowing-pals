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
    private let left: Left
    private let right: Right

    /// The right column's visible height.
    @State private var viewportHeight: CGFloat = 0

    init(@ViewBuilder left: () -> Left, @ViewBuilder right: () -> Right) {
        self.left = left()
        self.right = right()
    }

    var body: some View {
        HStack(alignment: .top, spacing: Tokens.Wide.paneGap) {
            left
                .frame(width: Tokens.Wide.profileLeftWidth)
                .frame(maxHeight: .infinity, alignment: .top)
                .padding(.bottom, Tokens.Spacing.tabScrollBottom)
            ScrollView {
                right
                    .padding(.bottom, Tokens.Spacing.tabScrollBottom)
                    .frame(minHeight: viewportHeight, alignment: .top)
            }
            .scrollIndicators(.hidden)
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { viewportHeight = $0 }
        }
    }
}
