//
//  TestDistanceTile.swift
//  Rowing Pals
//

import SwiftUI

/// A test on Rankings → Test results: its name, your best on it ("—" with none) and, when there
/// is one, your predicted time. On a wide window the test open beside the list has a brand edge.
struct TestDistanceTile: View {
    let tile: TestsViewModel.Tile
    var isSelected = false

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: Tokens.Radius.input, style: .continuous)
        VStack(spacing: 6) {
            Text(tile.test.label)
                .font(.system(size: 22, weight: .semibold))
                .tabularNumerals()
                .foregroundStyle(Tokens.Ink.primary)
                .lineLimit(1)
                .minimumScaleFactor(0.6)
            Text(tile.displayValue ?? "—")
                .textStyle(Typography.pill)
                .tabularNumerals()
                .foregroundStyle(Tokens.Ink.secondary)
                .lineLimit(1)
                .minimumScaleFactor(0.6)
            if let predicted = tile.predicted {
                Text("Predicted \(predicted)")
                    .textStyle(Typography.statLabel)
                    .tabularNumerals()
                    .foregroundStyle(Tokens.Accent.records)
                    .lineLimit(1)
                    .minimumScaleFactor(0.6)
            }
        }
        .padding(.horizontal, 6)
        .frame(maxWidth: .infinity, minHeight: Tokens.Size.testTile)
        .background {
            shape.fill(Tokens.Ink.primary.opacity(0.08))
        }
        .overlay {
            if isSelected { shape.strokeBorder(Tokens.Accent.brand, lineWidth: Tokens.Wide.selectedEdge) }
        }
        .accessibilityAddTraits(isSelected ? .isSelected : [])
    }
}
