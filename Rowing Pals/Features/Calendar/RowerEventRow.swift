//
//  RowerEventRow.swift
//  Rowing Pals
//

import SwiftUI

/// A race or club event (decision 68): its flag or calendar tile, name, days and place, the coach's
/// note, and "Can you race?" / "Can you come?" when it asks. Tapping it opens the event, which takes
/// a reason with Can't (only coaches see it).
struct RowerEventRow: View {
    let event: ClubEvent
    let viewModel: RowerCalendarViewModel

    @Environment(\.navigate) private var navigate
    /// Wide (decision 118): the session, water session or race open beside the Calendar gets a brand edge.
    @Environment(\.layoutWidth) private var layoutWidth
    @Environment(\.selectedDetailRoute) private var selectedDetail

    var body: some View {
        VStack(alignment: .leading, spacing: Tokens.Spacing.gap) {
            Button { navigate(.event(event.id)) } label: {
                HStack(spacing: Tokens.Spacing.loose) {
                    RPIconView(icon: event.kind == .race ? .flag : .calendar)
                        .textStyle(Typography.rowTitle)
                        .foregroundStyle(event.kind == .race ? Tokens.Accent.rank : Tokens.Ink.primary)
                        .frame(width: Tokens.Schedule.iconTile, height: Tokens.Schedule.iconTile)
                        .background(RoundedRectangle(cornerRadius: Tokens.Schedule.iconTileRadius, style: .continuous)
                            .fill(event.kind == .race ? Tokens.Accent.rankSoft : Tokens.Surface.raised))
                    VStack(alignment: .leading, spacing: 1) {
                        Text(event.name)
                            .textStyle(Typography.rowTitle)
                            .foregroundStyle(Tokens.Ink.primary)
                        Text([CalendarRules.eventDays(event, calendar: viewModel.calendar), event.place].compactMap { $0 }.joined(separator: " · "))
                            .textStyle(Typography.statLabel)
                            .tabularNumerals()
                            .foregroundStyle(Tokens.Ink.secondary)
                        if let note = event.note {
                            Text(note)
                                .textStyle(Typography.statLabel)
                                .foregroundStyle(Tokens.Ink.secondary)
                                .multilineTextAlignment(.leading)
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    RPIconView(icon: .chevronRight, size: Tokens.Icon.small)
                        .textStyle(Typography.pill)
                        .foregroundStyle(Tokens.Ink.secondary)
                }
                .foregroundStyle(Tokens.Ink.primary)
                .contentShape(Rectangle())
            }
            .buttonStyle(IconPressStyle())
            if event.asksAvailability {
                HStack {
                    Text(event.kind == .race ? "Can you race?" : "Can you come?")
                        .textStyle(Typography.meta)
                        .foregroundStyle(Tokens.Ink.secondary)
                    Spacer(minLength: 0)
                    AnswerControl(answer: viewModel.eventAnswers[event.id].map { $0 ? .going : .cant }) { answer in
                        Task { await viewModel.answer(event, canCome: answer == .going) }
                    }
                }
            }
        }
        .calendarSelectionEdge(layoutWidth == .wide && selectedDetail == .event(event.id))
    }
}
