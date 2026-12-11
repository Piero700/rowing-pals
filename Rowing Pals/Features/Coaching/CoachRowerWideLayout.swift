//
//  CoachRowerWideLayout.swift
//  Rowing Pals
//

import SwiftUI

/// A rower's page on a wide window (decision 118): a grid of cards instead of one long scroll.
/// The header with the prediction runs the full width; the effort chart sits beside This week;
/// coach marks and personal bests sit beside recent posts. The sections themselves are
/// `CoachRowerView`'s own, handed in, so the folded and unfolded pages show the same things.
struct CoachRowerWideLayout<Header: View, Effort: View, Week: View, Bests: View, Posts: View>: View {
    private let header: Header
    private let effort: Effort
    private let week: Week
    private let bests: Bests
    private let posts: Posts

    init(@ViewBuilder header: () -> Header, @ViewBuilder effort: () -> Effort, @ViewBuilder week: () -> Week,
         @ViewBuilder bests: () -> Bests, @ViewBuilder posts: () -> Posts) {
        self.header = header()
        self.effort = effort()
        self.week = week()
        self.bests = bests()
        self.posts = posts()
    }

    var body: some View {
        VStack(alignment: .leading, spacing: Tokens.Spacing.loose) {
            header
            WeightedRow(weights: [Tokens.Wide.coachChartWeight, 1], spacing: Tokens.Spacing.loose) {
                effort
                week
            }
            WeightedRow(weights: [1, 1], spacing: Tokens.Spacing.loose) {
                bests
                posts
            }
        }
    }
}
