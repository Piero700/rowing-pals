//
//  RowerWaterRow.swift
//  Rowing Pals
//

import SwiftUI

/// A water session on the selected day (decision 79): its times, title and the rower's boat and seat,
/// or how many boats it has; tapping opens it, read-only.
struct RowerWaterRow: View {
    let row: RowerCalendarViewModel.WaterRow
    let isFirst: Bool
    let calendar: Calendar

    @Environment(\.navigate) private var navigate
    /// Wide (decision 118): the session, water session or race open beside the Calendar gets a brand edge.
    @Environment(\.layoutWidth) private var layoutWidth
    @Environment(\.selectedDetailRoute) private var selectedDetail

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            if !isFirst { Rectangle().fill(Tokens.Surface.line).frame(height: Tokens.Grouped.hairline) }
            Button {
                navigate(.rowerWaterSession(row.session.id))
            } label: {
                HStack(spacing: Tokens.Spacing.gap) {
                    VStack(alignment: .leading, spacing: 0) {
                        Text(CalendarRules.time(row.session.startsAt, calendar: calendar))
                            .textStyle(Typography.rowTitle)
                        Text(CalendarRules.time(row.session.endsAt, calendar: calendar))
                            .textStyle(Typography.statLabel)
                            .foregroundStyle(Tokens.Ink.secondary)
                    }
                    .tabularNumerals()
                    .frame(width: Tokens.Schedule.timeColumn, alignment: .leading)
                    VStack(alignment: .leading, spacing: 1) {
                        Text(row.session.title)
                            .textStyle(Typography.rowTitle)
                        Text(row.detail)
                            .textStyle(Typography.statLabel)
                            .foregroundStyle(row.myBoat == nil ? Tokens.Ink.secondary : Tokens.Accent.brand)
                        if let others = row.otherBoatsLine {
                            Text(others)
                                .textStyle(Typography.statLabel)
                                .foregroundStyle(Tokens.Ink.secondary)
                                .multilineTextAlignment(.leading)
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    WaterChip(text: "Water")
                }
                .foregroundStyle(Tokens.Ink.primary)
                .contentShape(Rectangle())
            }
            .buttonStyle(IconPressStyle())
            .calendarSelectionEdge(layoutWidth == .wide && selectedDetail == .rowerWaterSession(row.session.id))
            .accessibilityHint("Opens the water session")
        }
        .padding(.top, Tokens.Spacing.loose)
    }
}
