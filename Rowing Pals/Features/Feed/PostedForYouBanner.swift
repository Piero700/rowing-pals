//
//  PostedForYouBanner.swift
//  Rowing Pals
//

import SwiftUI

/// On your own post when someone else posted it for you, rowing in turns (decision 112): "Posted for
/// you by Sam · Check your splits". Tapping it opens Check your splits.
struct PostedForYouBanner: View {
    let posterName: String
    let onCheckSplits: () -> Void

    var body: some View {
        Button(action: onCheckSplits) {
            HStack(spacing: Tokens.Spacing.tight) {
                Text("Posted for you by \(posterName) · \(Text("Check your splits").fontWeight(.semibold).foregroundStyle(Tokens.Accent.brand))")
                    .textStyle(Typography.detail)
                    .foregroundStyle(Tokens.Ink.secondary)
                    .multilineTextAlignment(.leading)
                    .frame(maxWidth: .infinity, alignment: .leading)
                RPIconView(icon: .chevronRight, size: Tokens.Icon.small)
                    .foregroundStyle(Tokens.Ink.faint)
            }
            .padding(.horizontal, Tokens.Spacing.card)
            .frame(minHeight: Tokens.Grouped.rowHeight)
            .glassSurface(cornerRadius: Tokens.Radius.card)
            .contentShape(Rectangle())
        }
        .buttonStyle(IconPressStyle())
        .accessibilityLabel("Posted for you by \(posterName). Check your splits")
    }
}
