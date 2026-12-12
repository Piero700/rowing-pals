//
//  CalendarAvailabilityCard.swift
//  Rowing Pals
//

import SwiftUI

/// Next week's availability, as one card that opens Who's available.
struct CalendarAvailabilityCard: View {
    let summary: String

    @Environment(\.navigate) private var navigate

    private static let cardShape = RoundedRectangle(cornerRadius: Tokens.Radius.card, style: .continuous)


    var body: some View {
        Button {
            navigate(.availability)
        } label: {
            HStack(spacing: Tokens.Spacing.loose) {
                RPIconView(icon: .peopleCheck)
                    .textStyle(Typography.cardTitle)
                    .foregroundStyle(Tokens.Accent.brand)
                    .frame(width: Tokens.Schedule.iconTile, height: Tokens.Schedule.iconTile)
                    .background(RoundedRectangle(cornerRadius: Tokens.Schedule.iconTileRadius, style: .continuous).fill(Tokens.Accent.brandSoft))
                VStack(alignment: .leading, spacing: 2) {
                    Text("Next week’s availability")
                        .textStyle(Typography.rowTitle)
                        .foregroundStyle(Tokens.Ink.primary)
                    Text(summary)
                        .textStyle(Typography.meta)
                        .tabularNumerals()
                        .foregroundStyle(Tokens.Ink.secondary)
                        .multilineTextAlignment(.leading)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                RPIconView(icon: .chevronRight, size: Tokens.Icon.small)
                    .textStyle(Typography.pill)
                    .foregroundStyle(Tokens.Ink.secondary)
            }
            .padding(Tokens.Spacing.card)
            .background {
            ZStack {
                Self.cardShape.fill(Tokens.Surface.card)
                Self.cardShape.fill(Tokens.Accent.brandSoft)
            }
        }
            .overlay { Self.cardShape.strokeBorder(Tokens.Surface.cardEdge, lineWidth: Tokens.Grouped.hairline) }
            .contentShape(Self.cardShape)
        }
        .buttonStyle(IconPressStyle())
        .padding(.top, Tokens.Spacing.group)
    }
}
