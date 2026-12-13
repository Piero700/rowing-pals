//
//  CalendarEventCard.swift
//  Rowing Pals
//

import SwiftUI

/// A race or event on the coach's Calendar: its days, place and who can come.
struct CalendarEventCard: View {
    let event: ClubEvent
    let viewModel: CoachCalendarViewModel

    @Environment(\.navigate) private var navigate

    private static let cardShape = RoundedRectangle(cornerRadius: Tokens.Radius.card, style: .continuous)


    var body: some View {
        let counts = viewModel.counts(for: event)
        return Button {
            navigate(.event(event.id))
        } label: {
            HStack(spacing: Tokens.Spacing.loose) {
                RPIconView(icon: event.kind == .race ? .flag : .calendar)
                    .textStyle(Typography.rowTitle)
                    .foregroundStyle(Tokens.Ink.primary)
                    .frame(width: Tokens.Schedule.iconTile, height: Tokens.Schedule.iconTile)
                    .background(RoundedRectangle(cornerRadius: Tokens.Schedule.iconTileRadius, style: .continuous).fill(Tokens.Surface.raised))
                VStack(alignment: .leading, spacing: 1) {
                    Text(event.name)
                        .textStyle(Typography.rowTitle)
                        .foregroundStyle(Tokens.Ink.primary)
                    Text([CalendarRules.eventDays(event, calendar: viewModel.calendar), event.place].compactMap { $0 }.joined(separator: " · "))
                        .textStyle(Typography.statLabel)
                        .tabularNumerals()
                        .foregroundStyle(Tokens.Ink.secondary)
                    if event.asksAvailability {
                        Text("\(counts.available) can \(event.kind == .race ? "race" : "come") · \(counts.cant) can’t · \(counts.noAnswer) no answer")
                            .textStyle(Typography.statLabel)
                            .tabularNumerals()
                            .foregroundStyle(Tokens.Ink.secondary)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                RPIconView(icon: .chevronRight, size: Tokens.Icon.small)
                    .textStyle(Typography.pill)
                    .foregroundStyle(Tokens.Ink.secondary)
            }
            .padding(Tokens.Spacing.card)
            .background(Self.cardShape.fill(Tokens.Surface.card))
            .overlay { Self.cardShape.strokeBorder(Tokens.Surface.cardEdge, lineWidth: Tokens.Grouped.hairline) }
            .contentShape(Self.cardShape)
        }
        .buttonStyle(IconPressStyle())
    }
}
