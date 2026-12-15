//
//  ReviewIntervalButton.swift
//  Rowing Pals
//

import SwiftUI

/// One answer to the intervals question, styled as the test suggestion's Yes and No.
struct ReviewIntervalButton: View {
    let label: String
    let isPrimary: Bool
    let action: () -> Void

    private static let shape = RoundedRectangle(cornerRadius: Tokens.Radius.input, style: .continuous)

    var body: some View {
        Button(action: action) {
            Text(label)
                .textStyle(Typography.rowTitle)
                .foregroundStyle(isPrimary ? Tokens.Ink.onBrand : Tokens.Ink.primary.opacity(0.8))
                .padding(.horizontal, 16)
                .padding(.vertical, Tokens.Spacing.tight)
                .background { Self.shape.fill(isPrimary ? Tokens.Accent.brand : Tokens.Ink.primary.opacity(0.1)) }
        }
        .buttonStyle(.plain)
    }
}
