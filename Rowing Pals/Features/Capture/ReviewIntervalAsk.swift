//
//  ReviewIntervalAsk.swift
//  Rowing Pals
//

import SwiftUI

/// The intervals question before it's answered (`ReviewIntervalQuestion`), styled as the test
/// suggestion: what the photos were read as, then Yes and No.
struct ReviewIntervalAsk: View {
    @Binding var segment: DraftSegment

    private static let shape = RoundedRectangle(cornerRadius: Tokens.Radius.card, style: .continuous)

    private var title: String {
        segment.isInterval ? "This looks like intervals." : "This looks like one continuous piece."
    }

    private var detail: String {
        guard segment.isInterval else { return "No rests between. Had rests? Say it was intervals." }
        if let repDistanceM = segment.repDistanceM, let count = segment.expectedRepCount {
            return "\(count) × \(repDistanceM)m with rests between. Only the reps go on the leaderboards, not the total."
        }
        return "Reps with rests between. Only the reps go on the leaderboards, not the total."
    }

    var body: some View {
        VStack(alignment: .leading, spacing: Tokens.Spacing.tight) {
            VStack(alignment: .leading, spacing: 2) {
                Text(title)
                    .textStyle(Typography.rowTitle)
                    .foregroundStyle(Tokens.Ink.primary)
                Text(detail)
                    .textStyle(Typography.bodySecondary)
                    .tabularNumerals()
                    .foregroundStyle(Tokens.Ink.secondary)
            }
            HStack(spacing: Tokens.Spacing.tight) {
                ReviewIntervalButton(label: "Yes", isPrimary: true) { segment.setInterval(segment.isInterval) }
                ReviewIntervalButton(label: segment.isInterval ? "No, one piece" : "No, intervals", isPrimary: false) {
                    segment.setInterval(!segment.isInterval)
                }
            }
        }
        .padding(Tokens.Spacing.loose)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background { Self.shape.fill(Tokens.Accent.brand.opacity(0.14)) }
        .overlay { Self.shape.strokeBorder(Tokens.Accent.brand.opacity(0.35), lineWidth: 1) }
    }
}
