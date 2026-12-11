//
//  TestLeaderboardTableEmpty.swift
//  Rowing Pals
//

import SwiftUI

/// What the wide test board shows with no rows: loading, an error, or nobody on it yet.
struct TestLeaderboardTableEmpty: View {
    let label: String
    let errorMessage: String?
    let isLoading: Bool

    var body: some View {
        VStack(spacing: Tokens.Spacing.chip) {
            if isLoading {
                ProgressView()
            } else if let errorMessage {
                Text("Couldn't load this leaderboard")
                    .textStyle(Typography.cardTitle)
                    .foregroundStyle(Tokens.Ink.primary)
                Text(errorMessage)
                    .textStyle(Typography.bodySecondary)
                    .foregroundStyle(Tokens.Ink.secondary)
                    .multilineTextAlignment(.center)
            } else {
                Text("Nobody's set this test yet")
                    .textStyle(Typography.cardTitle)
                    .foregroundStyle(Tokens.Ink.primary)
                Text("Post a \(label) main piece to be the first.")
                    .textStyle(Typography.bodySecondary)
                    .tabularNumerals()
                    .foregroundStyle(Tokens.Ink.secondary)
                    .multilineTextAlignment(.center)
            }
        }
        .padding(.horizontal, Tokens.Spacing.card)
        .padding(.top, Tokens.Spacing.loadingTop)
        .frame(maxWidth: .infinity)
    }
}
