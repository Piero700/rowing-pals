//
//  ProfileWideOtherRower.swift
//  Rowing Pals
//

import SwiftUI

/// Another rower's wide profile, right column (decision 22 on a wide window): their two personal bests
/// and their place in their own club. No tabs, chart or posts, as when folded.
struct ProfileWideOtherRower: View {
    let viewModel: ProfileViewModel
    let onOpenTest: (StandardTest) -> Void

    var body: some View {
        if viewModel.isLocked {
            ProfilePrivateCard()
        } else {
            VStack(alignment: .leading, spacing: 0) {
                ProfileSectionTitle(text: "Personal bests")
                LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: Tokens.Spacing.tight), count: 2),
                          spacing: Tokens.Spacing.tight) {
                    ForEach(viewModel.pbTiles.filter { ProfileOtherRowerSections.pbKeys.contains($0.test.key) }) { tile in
                        // Decision 21: their all-time best, not a season best.
                        PBTileView(tile: tile, label: tile.test.longTitle, footnote: "Personal best") { onOpenTest(tile.test) }
                    }
                }
                if viewModel.clubName != nil {
                    ProfileSectionTitle(text: "Club rankings")
                    ProfileClubRanksCard(viewModel: viewModel)
                }
            }
        }
    }
}
