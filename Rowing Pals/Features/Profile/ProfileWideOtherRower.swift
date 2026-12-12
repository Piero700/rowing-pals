//
//  ProfileWideOtherRower.swift
//  Rowing Pals
//

import SwiftUI

/// Another rower's wide profile, right column (decision 22 on a wide window): their two personal bests
/// their place in their own club, and this week's volume four across. Everything is as tall as its
/// content, so this column may end above or below the left one. No tabs, chart or posts, as when folded.
struct ProfileWideOtherRower: View {
    let viewModel: ProfileViewModel
    let onOpenTest: (StandardTest) -> Void

    var body: some View {
        if viewModel.isLocked {
            ProfilePrivateCard()
        } else {
            VStack(alignment: .leading, spacing: 0) {
                ProfileSectionTitle(text: "Personal bests")
                HStack(spacing: Tokens.Spacing.tight) {
                    ForEach(viewModel.pbTiles.filter { ProfileOtherRowerSections.pbKeys.contains($0.test.key) }) { tile in
                        // Decision 21: their all-time best, not a season best.
                        PBTileView(tile: tile, label: tile.test.longTitle, footnote: "Personal best") { onOpenTest(tile.test) }
                    }
                }
                if viewModel.clubName != nil {
                    ProfileSectionTitle(text: "Club rankings")
                    ProfileClubRanksCard(viewModel: viewModel)
                }
                ProfileSectionTitle(text: "Volume · This week")
                ProfileStatsTiles(stats: ProfileOtherRowerSections.stats(viewModel),
                                  columns: Tokens.Wide.profileOtherStatColumns)
            }
        }
    }
}
