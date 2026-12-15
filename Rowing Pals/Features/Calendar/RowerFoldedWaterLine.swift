//
//  RowerFoldedWaterLine.swift
//  Rowing Pals
//

import SwiftUI

/// Under a practice on the rower's Calendar, the boats planned for it (decision 123): your seat in
/// brand ("You’re at stroke in M1 four"), else "Boats planned". Opens the water session, as the
/// water row did; a tap of its own, beside the practice's.
struct RowerFoldedWaterLine: View {
    let row: RowerCalendarViewModel.WaterRow

    @Environment(\.navigate) private var navigate

    var body: some View {
        Button {
            navigate(.rowerWaterSession(row.session.id))
        } label: {
            HStack(spacing: Tokens.Spacing.tight) {
                RPIconView(icon: .boat, size: Tokens.Icon.small)
                VStack(alignment: .leading, spacing: 1) {
                    Text(row.foldedDetail)
                    if let others = row.otherBoatsLine {
                        Text(others).foregroundStyle(Tokens.Ink.secondary)
                    }
                }
                .textStyle(Typography.statLabel)
                .multilineTextAlignment(.leading)
                Spacer(minLength: 0)
                RPIconView(icon: .chevronRight, size: Tokens.Icon.small)
                    .foregroundStyle(Tokens.Ink.faint)
            }
            .foregroundStyle(row.myBoat == nil ? Tokens.Ink.secondary : Tokens.Accent.brand)
            .frame(minHeight: Tokens.Size.minTap)
            .contentShape(Rectangle())
        }
        .buttonStyle(IconPressStyle())
        .accessibilityLabel(["Boats: \(row.foldedDetail)", row.otherBoatsLine].compactMap { $0 }.joined(separator: ". "))
    }
}
