//
//  CoxBoatsCard.swift
//  Rowing Pals
//

import SwiftUI

/// A cox's week (decision 131), under the picked day on the rower's Calendar: every water session of
/// the open week with boats going out — their own boat, then the others. Tap one for the crews.
struct CoxBoatsCard: View {
    let viewModel: RowerCalendarViewModel

    @Environment(\.navigate) private var navigate

    @AppStorage(WaterCalendarScope.storageKey) private var scope: WaterCalendarScope = .club

    var body: some View {
        // A coach or admin who coxes can read sessions with nothing published yet: they aren't boats going out.
        let rows = viewModel.waterInOpenWeek.filter { $0.myBoat != nil || !$0.otherBoats.isEmpty }
        VStack(alignment: .leading, spacing: 0) {
            SectionTitle(viewModel.isAwayFromToday ? "Boats that week" : "Boats this week")
            if rows.isEmpty {
                Text(scope == .mine ? "You’re not in a boat this week." : "No boats published for this week yet.")
                    .textStyle(Typography.meta)
                    .foregroundStyle(Tokens.Ink.secondary)
                    .padding(.horizontal, 4)
            } else {
                VStack(spacing: 0) {
                    ForEach(Array(rows.enumerated()), id: \.element.id) { index, row in
                        if index > 0 { GroupedDivider() }
                        button(row)
                    }
                }
                .rowerCalendarCard()
            }
        }
    }

    private func button(_ row: RowerCalendarViewModel.WaterRow) -> some View {
        let calendar = viewModel.calendar
        return Button {
            navigate(.rowerWaterSession(row.session.id))
        } label: {
            HStack(spacing: Tokens.Spacing.tight) {
                VStack(alignment: .leading, spacing: 2) {
                    Text("\(CalendarRules.dayLabel(row.session.startsAt, calendar: calendar)) · \(CalendarRules.time(row.session.startsAt, calendar: calendar)) · \(row.session.title)")
                        .textStyle(Typography.rowTitle)
                        .tabularNumerals()
                        .foregroundStyle(Tokens.Ink.primary)
                    if row.myBoat != nil {
                        Text(row.detail)
                            .textStyle(Typography.statLabel)
                            .foregroundStyle(Tokens.Accent.brand)
                    }
                    if let others = row.otherBoatsLine {
                        Text(others)
                            .textStyle(Typography.statLabel)
                            .foregroundStyle(Tokens.Ink.secondary)
                    }
                }
                .multilineTextAlignment(.leading)
                Spacer(minLength: 0)
                RPIconView(icon: .chevronRight, size: Tokens.Icon.small)
                    .foregroundStyle(Tokens.Ink.faint)
            }
            .padding(.horizontal, Tokens.Spacing.card)
            .padding(.vertical, Tokens.Spacing.tight)
            .frame(minHeight: Tokens.Grouped.rowHeight)
            .contentShape(Rectangle())
        }
        .buttonStyle(IconPressStyle())
        .accessibilityElement(children: .combine)
        .accessibilityHint("Opens the crews")
    }
}
