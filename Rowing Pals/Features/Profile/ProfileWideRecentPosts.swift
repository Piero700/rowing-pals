//
//  ProfileWideRecentPosts.swift
//  Rowing Pals
//

import SwiftUI

/// The newest posts, `Tokens.Wide.profilePostsColumns` across, as many whole rows as fit in the height
/// the column has left (decision 118).
struct ProfileWideRecentPosts: View {
    let viewModel: ProfileViewModel
    let onDelete: (UUID) -> Void

    var body: some View {
        GeometryReader { proxy in
            ProfilePostsGrid(
                viewModel: viewModel,
                columns: Tokens.Wide.profilePostsColumns,
                maxCount: ProfileWideRules.recentPostCount(
                    height: proxy.size.height, width: proxy.size.width,
                    columns: Tokens.Wide.profilePostsColumns, spacing: Tokens.Spacing.photoGap),
                topInset: 0,
                onDelete: onDelete
            )
        }
        .frame(maxHeight: .infinity)
    }
}
