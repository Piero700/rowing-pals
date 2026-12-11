//
//  ProfileWideLayout.swift
//  Rowing Pals
//

import SwiftUI

/// The wide Profile's two columns (decision 118): the narrow left column (`Tokens.Wide.profileLeftWidth`)
/// with the overview and the chart, and the right column with the pill and what it picks. Both are as tall
/// as the screen at least, so the chart on the left and the recent posts on the right can fill the height;
/// the foot is kept clear of the floating tab bar.
struct ProfileWideLayout<Left: View, Right: View>: View {
    /// The height of the scroll view's visible area.
    let minHeight: CGFloat
    private let left: Left
    private let right: Right

    init(minHeight: CGFloat, @ViewBuilder left: () -> Left, @ViewBuilder right: () -> Right) {
        self.minHeight = minHeight
        self.left = left()
        self.right = right()
    }

    var body: some View {
        HStack(alignment: .top, spacing: Tokens.Wide.paneGap) {
            left
                .frame(width: Tokens.Wide.profileLeftWidth)
                .frame(maxHeight: .infinity, alignment: .top)
            right
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        }
        .padding(.bottom, Tokens.Spacing.tabScrollBottom)
        .frame(minHeight: minHeight, alignment: .top)
    }
}
