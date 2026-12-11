//
//  ProfileWideIdentity.swift
//  Rowing Pals
//

import SwiftUI

/// The wide Profile's who-it-is block (decision 118): a smaller picture beside the name, username and
/// club, so the whole left column fits the window. Your own shows "Club · Level"; another rower's the club,
/// then whether the profile is public.
struct ProfileWideIdentity: View {
    let viewModel: ProfileViewModel
    let isOtherRower: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: Tokens.Spacing.tight) {
            HStack(spacing: Tokens.Spacing.gap) {
                ProfileAvatar(viewModel: viewModel, isOtherRower: isOtherRower, diameter: Tokens.Wide.profileAvatar)
                VStack(alignment: .leading, spacing: Tokens.Spacing.line) {
                    Text(viewModel.displayName)
                        .textStyle(Typography.profileName)
                        .foregroundStyle(Tokens.Ink.primary)
                        .lineLimit(2)
                        .minimumScaleFactor(0.8)
                    if let username = viewModel.username {
                        Text("@\(username)")
                            .textStyle(Typography.meta)
                            .foregroundStyle(Tokens.Ink.secondary)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            // The club runs the width of the column, under the picture and name.
            HStack(spacing: Tokens.Spacing.verifiedGap) {
                ClubNameLabel(name: viewModel.clubName ?? "No club",
                              isVerified: viewModel.clubName != nil && viewModel.clubIsVerified,
                              badgeSize: Tokens.Icon.badge)
                if let level { Text("· \(level)") }
            }
            .textStyle(Typography.meta)
            .foregroundStyle(Tokens.Ink.secondary)
            if isOtherRower {
                Text(viewModel.isPrivateAccount ? "Private profile" : "Public profile")
                    .textStyle(Typography.meta)
                    .foregroundStyle(Tokens.Ink.secondary)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.top, Tokens.Spacing.tight)
        .padding(.bottom, Tokens.Spacing.tight)
    }

    /// Your own profile's "Level" (none for another rower or a coach-only account).
    private var level: String? {
        if isOtherRower || !viewModel.isRower { return nil }
        let level = viewModel.categoryLabel.capitalized
        return level.isEmpty ? nil : level
    }
}
