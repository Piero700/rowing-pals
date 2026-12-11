//
//  ProfileWideLeftColumn.swift
//  Rowing Pals
//

import SwiftUI

/// The wide Profile's left column (decision 118): who it is, the followers, the four figures as
/// tiles two across, and on your own profile the weekly volume chart filling the rest of the height.
struct ProfileWideLeftColumn: View {
    let viewModel: ProfileViewModel
    let isOtherRower: Bool

    private static let shape = RoundedRectangle(cornerRadius: Tokens.Radius.card, style: .continuous)

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            ProfileIdentity(viewModel: viewModel, isOtherRower: isOtherRower)
            ProfileSocialRow(viewModel: viewModel, isOtherRower: isOtherRower)
            if !viewModel.isLocked {
                if isOtherRower {
                    ProfileSectionTitle(text: "Volume · This week")
                    ProfileStatsTiles(stats: ProfileOtherRowerSections.stats(viewModel))
                } else {
                    ProfileStatsTiles(stats: ProfileStatsCard.own(viewModel))
                        .padding(.top, Tokens.Spacing.loose)
                    ProfileSectionHeader(text: "Weekly volume") { ProfileChip(text: "12 weeks") }
                    WeeklyVolumeChart(weeks: viewModel.weeklyVolumes, fillsHeight: true)
                        .padding(.vertical, Tokens.Spacing.card)
                        .padding(.horizontal, Tokens.Spacing.card)
                        .frame(maxHeight: .infinity, alignment: .top)
                        .background(Self.shape.fill(Tokens.Surface.card))
                        .overlay { Self.shape.strokeBorder(Tokens.Surface.cardEdge, lineWidth: Tokens.Grouped.hairline) }
                }
            }
        }
    }
}
