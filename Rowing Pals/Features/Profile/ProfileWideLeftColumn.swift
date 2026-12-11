//
//  ProfileWideLeftColumn.swift
//  Rowing Pals
//

import SwiftUI

/// The wide Profile's left column (decision 118): who it is, the followers, the four figures as
/// tiles two across, and the weekly volume chart filling the rest of the height. All of it fits the
/// unfolded window without scrolling. Another rower's has just who they are and Follow.
struct ProfileWideLeftColumn: View {
    let viewModel: ProfileViewModel
    let isOtherRower: Bool

    private static let shape = RoundedRectangle(cornerRadius: Tokens.Radius.card, style: .continuous)

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            ProfileWideIdentity(viewModel: viewModel, isOtherRower: isOtherRower)
            if isOtherRower {
                // Their bests and club ranks fill the right column; their figures share the rest of this one.
                ProfileSocialRow(viewModel: viewModel, isOtherRower: true)
                if !viewModel.isLocked {
                    ProfileSectionTitle(text: "Volume · This week")
                    ProfileStatsTiles(stats: ProfileOtherRowerSections.stats(viewModel), fillsHeight: true)
                        .frame(maxHeight: .infinity)
                }
            } else {
                ProfileWideSocialRow(viewModel: viewModel)
                if !viewModel.isLocked {
                    ProfileStatsTiles(stats: ProfileStatsCard.own(viewModel))
                        .padding(.top, Tokens.Spacing.tight)
                    WeeklyVolumeChart(weeks: viewModel.weeklyVolumes, fillsHeight: true)
                        .padding(Tokens.Spacing.loose)
                        .frame(maxHeight: .infinity, alignment: .top)
                        .background(Self.shape.fill(Tokens.Surface.card))
                        .overlay { Self.shape.strokeBorder(Tokens.Surface.cardEdge, lineWidth: Tokens.Grouped.hairline) }
                        .padding(.top, Tokens.Spacing.tight)
                }
            }
        }
    }
}
