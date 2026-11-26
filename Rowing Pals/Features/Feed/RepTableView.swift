//
//  RepTableView.swift
//  Rowing Pals
//

import SwiftUI

/// An interval piece's reps as a table, in the style of the coach notepad's Scores table: a header
/// of small grey labels, then one row per rep under hairlines. The fastest split is in the records
/// colour. `limit` cuts it to the first rows for the feed card.
struct RepTableView: View {
    let reps: [FeedRep]
    var limit: Int?

    private var shown: [FeedRep] { limit.map { Array(reps.prefix($0)) } ?? reps }
    private var fastestNumber: Int? { FeedRep.fastest(in: reps)?.number }

    var body: some View {
        VStack(spacing: 0) {
            header
            ForEach(shown) { rep in
                RepRow(rep: rep, isFastest: rep.number == fastestNumber)
            }
        }
    }

    private var header: some View {
        HStack(spacing: 0) {
            Text("#").frame(width: Tokens.Feed.repNumberColumn, alignment: .leading)
            Text("Time").frame(maxWidth: .infinity)
            Text("Metres").frame(maxWidth: .infinity)
            Text("/500m").frame(maxWidth: .infinity)
            Text("Rate").frame(maxWidth: .infinity)
        }
        .textStyle(Typography.statLabel)
        .foregroundStyle(Tokens.Ink.secondary)
        .frame(height: Tokens.Size.chip)
        .accessibilityHidden(true)
    }
}

private struct RepRow: View {
    let rep: FeedRep
    let isFastest: Bool

    var body: some View {
        VStack(spacing: 0) {
            Divider().overlay(Tokens.Surface.cardEdge)
            HStack(spacing: 0) {
                Text("\(rep.number)")
                    .textStyle(Typography.statLabel)
                    .tabularNumerals()
                    .foregroundStyle(Tokens.Ink.faint)
                    .frame(width: Tokens.Feed.repNumberColumn, alignment: .leading)
                cell(rep.timeMs.formattedDurationMs, colour: Tokens.Ink.primary)
                cell(rep.distanceM.formattedMetres, colour: Tokens.Ink.primary)
                cell(WorkoutRules.splitTenthsText(rep.splitMs),
                     colour: isFastest ? Tokens.Accent.records : Tokens.Ink.primary)
                cell(rep.rate.map { "\($0)" } ?? "–", colour: rep.rate == nil ? Tokens.Ink.faint : Tokens.Ink.primary)
            }
            .frame(minHeight: Tokens.Notepad.rowContentHeight, maxHeight: Tokens.Notepad.rowContentHeight)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(accessibilityText)
    }

    private func cell(_ text: String, colour: Color) -> some View {
        Text(text)
            .textStyle(Typography.rowTitle)
            .tabularNumerals()
            .foregroundStyle(colour)
            .lineLimit(1)
            .minimumScaleFactor(0.8)
            .frame(maxWidth: .infinity)
    }

    private var accessibilityText: String {
        var parts = ["Rep \(rep.number)", rep.timeMs.formattedDurationMs, rep.distanceM.formattedMetres,
                     "split \(WorkoutRules.splitTenthsText(rep.splitMs))"]
        if let rate = rep.rate { parts.append("rate \(rate)") }
        if isFastest { parts.append("fastest") }
        return parts.joined(separator: ", ")
    }
}
