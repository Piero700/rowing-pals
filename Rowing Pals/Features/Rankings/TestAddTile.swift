//
//  TestAddTile.swift
//  Rowing Pals
//

import SwiftUI

/// The trailing "+ Add test" tile after the tests, the same size as a test tile, for a club's
/// admins and up (decision 28).
struct TestAddTile: View {
    var body: some View {
        VStack(spacing: 6) {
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
    }
}
