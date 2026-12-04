//
//  RowerAnswerBanner.swift
//  Rowing Pals
//

import SwiftUI

/// "Say which sessions you can make" (decisions 68, 114): how many of this week's and next week's
/// open sessions the rower has answered, and Available for the rest in one tap.
struct RowerAnswerBanner: View {
    let viewModel: RowerCalendarViewModel

    private static let shape = RoundedRectangle(cornerRadius: Tokens.Radius.card, style: .continuous)

    var body: some View {
        let total = viewModel.bannerOpen.count
        let answered = viewModel.bannerAnswered
        let rest = viewModel.bannerRest.count
        VStack(alignment: .leading, spacing: 2) {
            Text("Say which sessions you can make")
                .textStyle(Typography.cardTitle)
                .foregroundStyle(Tokens.Ink.primary)
            GuidedText("\(answered) of \(total) answered for this week and next.",
                       hint: "Your coaches plan the week from your answers, so a week’s notice helps.")
                .textStyle(Typography.meta)
                .tabularNumerals()
                .foregroundStyle(Tokens.Ink.secondary)
            ProgressView(value: Double(answered), total: Double(max(total, 1)))
                .tint(Tokens.Accent.brand)
                .padding(.vertical, Tokens.Spacing.loose)
            if rest > 0 {
                Button {
                    Task { await viewModel.answerRestAvailable() }
                } label: {
                    Label("Available for the other \(rest)", icon: .check, size: Tokens.Icon.small)
                }
                .buttonStyle(.rpGlass)
            }
        }
        .padding(Tokens.Spacing.card)
        .background {
            ZStack {
                Self.shape.fill(Tokens.Surface.card)
                Self.shape.fill(Tokens.Accent.brandSoft)
            }
        }
        .overlay { Self.shape.strokeBorder(Tokens.Surface.cardEdge, lineWidth: Tokens.Grouped.hairline) }
    }
}
