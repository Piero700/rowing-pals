//
//  ProfileWideContent.swift
//  Rowing Pals
//

import SwiftUI

/// The Profile on a wide window (decision 118), for your own profile and another rower's: the overview,
/// figures and weekly chart pinned on the left, the pill with the bests and recent posts scrolling on the right.
struct ProfileWideContent: View {
    let viewModel: ProfileViewModel
    let isOtherRower: Bool
    @Binding var tab: ProfileWideTab
    let onOpenTest: (StandardTest) -> Void
    let onShowAllPBs: () -> Void
    let onExplain: (ProfileView.PredictedDistance) -> Void
    let onDelete: (UUID) -> Void

    var body: some View {
        ProfileWideLayout {
            ProfileWideLeftColumn(viewModel: viewModel, isOtherRower: isOtherRower)
        } right: {
            ProfileWideRightColumn(
                viewModel: viewModel, isOtherRower: isOtherRower, tab: $tab,
                onOpenTest: onOpenTest, onShowAllPBs: onShowAllPBs, onExplain: onExplain, onDelete: onDelete)
        }
    }
}
