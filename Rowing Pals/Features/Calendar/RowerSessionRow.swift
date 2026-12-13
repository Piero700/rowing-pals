//
//  RowerSessionRow.swift
//  Rowing Pals
//

import SwiftUI

/// A practice on the selected day (decisions 68, 115, 116): start and end, what and where — a
/// weights or mixed session says how many exercises or rounds — the workouts set inside it, and the
/// rower's Available · Can't. Tapping it opens the practice. Boats planned for it show under it as
/// their own tap — your seat, or "Boats planned" (decision 123) — instead of a second item.
struct RowerSessionRow: View {
    let practice: Practice
    let isFirst: Bool
    let viewModel: RowerCalendarViewModel

    @Environment(\.navigate) private var navigate
    /// Wide (decision 118): the session, water session or race open beside the Calendar gets a brand edge.
    @Environment(\.layoutWidth) private var layoutWidth
    @Environment(\.selectedDetailRoute) private var selectedDetail

    var body: some View {
        let calendar = viewModel.calendar
        VStack(alignment: .leading, spacing: 6) {
            if !isFirst { Rectangle().fill(Tokens.Surface.line).frame(height: Tokens.Grouped.hairline) }
            HStack(spacing: Tokens.Spacing.gap) {
                Button {
                    navigate(.practice(practice.id))
                } label: {
                    HStack(spacing: Tokens.Spacing.gap) {
                        VStack(alignment: .leading, spacing: 0) {
                            Text(CalendarRules.time(practice.startsAt, calendar: calendar))
                                .textStyle(Typography.rowTitle)
                            Text(CalendarRules.time(practice.endsAt, calendar: calendar))
                                .textStyle(Typography.statLabel)
                                .foregroundStyle(Tokens.Ink.secondary)
                        }
                        .tabularNumerals()
                        .frame(width: Tokens.Schedule.timeColumn, alignment: .leading)
                        VStack(alignment: .leading, spacing: 1) {
                            Text(practice.displayTitle)
                                .textStyle(Typography.rowTitle)
                            let detail = [practice.place, PlanRules.summary(practice)].compactMap { $0 }
                            if !detail.isEmpty {
                                Text(detail.joined(separator: " · "))
                                    .textStyle(Typography.statLabel)
                                    .tabularNumerals()
                                    .foregroundStyle(Tokens.Ink.secondary)
                            }
                            ForEach(viewModel.workouts(during: practice)) { workout in
                                Text("Workout: \(workout.title)")
                                    .textStyle(Typography.statLabel)
                                    .foregroundStyle(Tokens.Accent.brand)
                            }
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                    }
                    .foregroundStyle(Tokens.Ink.primary)
                    .contentShape(Rectangle())
                }
                .buttonStyle(IconPressStyle())
                AnswerControl(
                    answer: viewModel.answers[practice.id],
                    isEnabled: CalendarRules.canAnswer(practice, now: Date())
                ) { answer in
                    Task { await viewModel.answer(practice, answer) }
                }
            }
            .calendarSelectionEdge(layoutWidth == .wide && selectedDetail == .practice(practice.id))
            ForEach(viewModel.water(in: practice)) { row in
                RowerFoldedWaterLine(row: row)
                    .padding(.leading, Tokens.Schedule.timeColumn + Tokens.Spacing.gap)
                    .calendarSelectionEdge(layoutWidth == .wide && selectedDetail == .rowerWaterSession(row.session.id))
            }
            if viewModel.answers[practice.id] == .cant, let reason = viewModel.reasons[practice.id] {
                Text("“\(reason)” · only your coaches see this")
                    .textStyle(Typography.statLabel)
                    .foregroundStyle(Tokens.Ink.secondary)
                    .padding(.leading, Tokens.Schedule.timeColumn + Tokens.Spacing.gap)
            }
        }
        .padding(.top, Tokens.Spacing.loose)
    }
}
