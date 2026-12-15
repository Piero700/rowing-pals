//
//  ReviewRepSplits.swift
//  Rowing Pals
//

import SwiftUI

/// An interval piece's reps on Review, tucked under one row so the screen stays quiet (user,
/// 2026-12-11): "Rep splits · 10" with a chevron that turns as it opens. Open, every rep's time,
/// metres and rate can be corrected; its split is worked out. Only shown when every rep is on the
/// photos — otherwise `ReviewMissingReps` asks for another photo instead.
struct ReviewRepSplits: View {
    @Binding var segment: DraftSegment
    @State private var isOpen = false

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Button {
                withAnimation(.snappy) { isOpen.toggle() }
            } label: {
                HStack(spacing: Tokens.Spacing.tight) {
                    Text("Rep splits")
                        .textStyle(Typography.rowTitle)
                        .foregroundStyle(Tokens.Ink.primary)
                    Text("\(segment.reps.count)")
                        .textStyle(Typography.rowTitle)
                        .tabularNumerals()
                        .foregroundStyle(Tokens.Ink.secondary)
                    Spacer(minLength: 0)
                    Text(isOpen ? "Hide" : "Show and edit")
                        .textStyle(Typography.pill)
                        .foregroundStyle(Tokens.Accent.brand)
                    RPIconView(icon: .chevronDown, size: Tokens.Icon.small)
                        .foregroundStyle(Tokens.Accent.brand)
                        .rotationEffect(.degrees(isOpen ? 180 : 0))
                }
                .frame(minHeight: Tokens.Size.minTap)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Rep splits, \(segment.reps.count) reps")
            .accessibilityHint(isOpen ? "Hides the reps" : "Shows every rep so you can correct it")

            // Said whether the reps are open or not, so a doubtful one isn't missed.
            if let caption = segment.repsCaption {
                Text(caption)
                    .textStyle(Typography.statLabel)
                    .tabularNumerals()
                    .foregroundStyle(Tokens.Accent.brand)
            }

            if isOpen {
                let doubtful = segment.doubtfulReps
                ReviewRepTableHeader()
                ForEach(Array(segment.reps.enumerated()), id: \.offset) { index, rep in
                    ReviewRepRow(number: index + 1, rep: rep, isDoubtful: doubtful.contains(index)) { corrected in
                        segment.setRep(index, to: corrected)
                    }
                }
                Text("Changing a rep changes the piece's totals. Numbers you change show as edited on the post.")
                    .textStyle(Typography.statLabel)
                    .foregroundStyle(Tokens.Ink.secondary)
                    .padding(.top, Tokens.Spacing.tight)
                    .guidance()
            }
        }
    }
}
