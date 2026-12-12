//
//  ProfileWideColumns.swift
//  Rowing Pals
//

import SwiftUI

/// The wide Profile's two columns (decision 118, revised 2026-12-12): the left one a phone's width
/// (`Tokens.Wide.profileLeftWidth`), the right one the rest. Each scrolls on its own and keeps its foot
/// clear of the floating tab bar. Only a container: the pieces in it are the phone's own.
struct ProfileWideColumns<Left: View, Right: View>: View {
    /// The tab bar along the bottom or on the right decides the room left below the last row.
    @Environment(\.tabBarPlacement) private var tabBarPlacement
    /// Taps on the tab while it's showing: the right-hand column scrolls to the top and refreshes.
    let reselects: Int
    let refresh: () async -> Void
    private let left: Left
    private let right: Right

    init(reselects: Int, refresh: @escaping () async -> Void,
         @ViewBuilder left: () -> Left, @ViewBuilder right: () -> Right) {
        self.reselects = reselects
        self.refresh = refresh
        self.left = left()
        self.right = right()
    }

    var body: some View {
        HStack(alignment: .top, spacing: Tokens.Wide.paneGap) {
            ScrollView {
                left.padding(.bottom, tabBarPlacement.scrollBottom)
            }
            .scrollBounceBehavior(.basedOnSize)
            .frame(width: Tokens.Wide.profileLeftWidth)
            ScrollView {
                right.padding(.bottom, tabBarPlacement.scrollBottom)
            }
            .scrollsToTopOnReselect(reselects, refresh: refresh)
            .tracksFloatingBar()
        }
    }
}
