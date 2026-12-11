//
//  ProfileWideSocialRow.swift
//  Rowing Pals
//

import SwiftUI

/// Your own wide Profile's followers line (decision 118): Followers, Following and Find rowers on one row,
/// with Follow requests under it when someone is waiting.
struct ProfileWideSocialRow: View {
    let viewModel: ProfileViewModel
    @Environment(\.navigate) private var navigate

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 0) {
                if !viewModel.isLocked, let userId = viewModel.profileUserId {
                    ProfileCountButton(value: viewModel.followerCount, label: "Followers", horizontalPadding: Tokens.Spacing.caption) {
                        navigate(.people(.followers(userId)))
                    }
                    ProfileCountButton(value: viewModel.followingCount, label: "Following", horizontalPadding: Tokens.Spacing.caption) {
                        navigate(.people(.following(userId)))
                    }
                }
                Spacer(minLength: 0)
                Button("Find rowers") { navigate(.people(.find)) }
                    .buttonStyle(.rpText)
                    .lineLimit(1)
                    .minimumScaleFactor(0.8)
            }
            if viewModel.pendingRequestCount > 0 {
                Button {
                    navigate(.followRequests)
                } label: {
                    HStack {
                        Text("Follow requests · \(viewModel.pendingRequestCount)")
                            .tabularNumerals()
                        Spacer()
                        RPIconView(icon: .chevronRight, size: Tokens.Icon.small)
                    }
                }
                .buttonStyle(.rpGlass)
            }
        }
    }
}
