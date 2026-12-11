//
//  ReviewRepTableHeader.swift
//  Rowing Pals
//

import SwiftUI

/// The small grey labels over Review's rep rows, in the post's rep-table order.
struct ReviewRepTableHeader: View {
    var body: some View {
        HStack(spacing: Tokens.Review.repFieldSpacing) {
            Text("#").frame(width: Tokens.Review.repNumberColumn, alignment: .leading)
            Text("Time").frame(maxWidth: .infinity, alignment: .leading)
            Text("Metres").frame(maxWidth: .infinity, alignment: .leading)
            Text("/500m").frame(maxWidth: .infinity, alignment: .leading)
            Text("Rate").frame(maxWidth: .infinity, alignment: .leading)
        }
        .textStyle(Typography.statLabel)
        .foregroundStyle(Tokens.Ink.secondary)
        .padding(.top, Tokens.Spacing.tight)
        .accessibilityHidden(true)
    }
}
