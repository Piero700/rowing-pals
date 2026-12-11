//
//  ReviewMissingReps.swift
//  Rowing Pals
//

import SwiftUI

/// An interval piece whose photos don't show every rep (user, 2026-12-11): no reps are made up and
/// no rep table is posted, only the summary. Asks whether there's another photo of the workout;
/// one added joins this piece, and once every rep is there the rep splits appear.
struct ReviewMissingReps: View {
    let segment: DraftSegment
    let onAddPhoto: () -> Void

    private var countLine: String {
        let read = segment.reps.count
        if let expected = segment.expectedRepCount {
            return "\(min(read, expected)) of \(expected) reps are on your photos"
        }
        if read == 0 { return "No reps could be read off your photos" }
        return "Not every rep is on your photos (\(read) read)"
    }

    var body: some View {
        VStack(alignment: .leading, spacing: Tokens.Spacing.tight) {
            Text(countLine)
                .textStyle(Typography.rowTitle)
                .tabularNumerals()
                .foregroundStyle(Tokens.Ink.primary)
            Text("Have another photo of this workout? Scroll the monitor to the reps that are missing and add a photo of that screen. Without it, the post shows the summary only.")
                .textStyle(Typography.statLabel)
                .foregroundStyle(Tokens.Ink.secondary)
            Button(action: onAddPhoto) {
                Label("Add photo", icon: .camera)
                    .textStyle(Typography.pill)
                    .foregroundStyle(Tokens.Accent.brand)
                    .frame(minHeight: Tokens.Size.minTap)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
        }
    }
}
