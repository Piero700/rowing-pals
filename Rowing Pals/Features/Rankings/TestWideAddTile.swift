//
//  TestWideAddTile.swift
//  Rowing Pals
//

import SwiftUI

/// The "+ Add test" tile at the end of the wide list, for a club's admins and up (decision 28).
struct TestWideAddTile: View {
    var body: some View {
        VStack(spacing: Tokens.Spacing.chip) {
            RPIconView(icon: .plus, size: Tokens.Icon.large)
            Text("Add test")
                .textStyle(Typography.pill)
        }
        .foregroundStyle(Tokens.Accent.brand)
        .frame(maxWidth: .infinity, minHeight: Tokens.Size.testTile)
        .background {
            RoundedRectangle(cornerRadius: Tokens.Radius.input, style: .continuous)
                .fill(Tokens.Ink.primary.opacity(0.08))
        }
        .accessibilityLabel("Add a club test")
    }
}
