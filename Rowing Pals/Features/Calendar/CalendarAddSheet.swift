//
//  CalendarAddSheet.swift
//  Rowing Pals
//

import SwiftUI

/// Add on a day of the coach's Calendar (CoachCalendarAdd; decisions 68, 115): a practice, a weights
/// or mixed session, a land session, a water session, a race or regatta, or another event.
struct CalendarAddSheet: View {
    let day: Date
    let calendar: Calendar
    let onChoose: (AppRoute) -> Void

    @Environment(\.dismiss) private var dismiss
    /// The options' own height, so the sheet shows all four without scrolling.
    @State private var contentHeight: CGFloat = 600


    var body: some View {
        VStack(alignment: .leading, spacing: Tokens.Spacing.tight) {
            HStack {
                Text("Add to \(CalendarRules.dayLabel(day, calendar: calendar))")
                    .textStyle(Typography.selectedValue)
                    .tabularNumerals()
                    .foregroundStyle(Tokens.Ink.primary)
                Spacer(minLength: 0)
                Button("Cancel") { dismiss() }
                    .buttonStyle(.rpText)
            }
            .padding(.bottom, 4)
            GroupedSection {
                option(.calendar, "Practice", "A time and place for squads. Can repeat every week, and rowers say if they can come.",
                       .newPractice(day))
                GroupedDivider()
                option(.dumbbell, "Weights session", "In the gym: a time and place, and the exercises with sets, reps and loads. Rowers say if they can come.", .newPlannedPractice(.weights, day))
                GroupedDivider()
                option(.dumbbell, "Mixed session", "Circuits: erg pieces and exercises in order, repeated for a number of rounds. Rowers say if they can come.", .newPlannedPractice(.mixed, day))
                GroupedDivider()
                option(.stopwatch, "Land session", "An erg workout with pieces and target splits.", .newWorkoutOn(day))
                GroupedDivider()
                option(.boat, "Water session", "The plan, then crew the boats from who’s available.",
                       .newWaterSession(WaterSessionSeed(day: day)))
                GroupedDivider()
                option(.flag, "Race or regatta", "Rowers say if they can race. Crew the boats when you know.", .newEvent(.race, day))
                GroupedDivider()
                option(.clock, "Other event", "A meeting, social or kit day. Shows in everyone’s calendar.", .newEvent(.event, day))
            }
        }
        .padding(.horizontal, Tokens.Spacing.screen)
        .padding(.top, Tokens.Spacing.group)
        .padding(.bottom, Tokens.Spacing.loose)
        .fixedSize(horizontal: false, vertical: true)
        .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { contentHeight = $0 }
        .presentationDetents([.height(contentHeight)])
        .presentationDragIndicator(.visible)
        .presentationBackground(Tokens.Base.ground)
    }

    private func option(_ symbol: RPIcon, _ title: String, _ detail: String, _ route: AppRoute) -> some View {
        Button {
            onChoose(route)
        } label: {
            HStack(spacing: Tokens.Spacing.loose) {
                RPIconView(icon: symbol, size: Tokens.Icon.large)
                    .textStyle(Typography.cardTitle)
                    .foregroundStyle(Tokens.Accent.brand)
                    .frame(width: Tokens.Size.rowIcon, height: Tokens.Size.rowIcon)
                    .background(RoundedRectangle(cornerRadius: Tokens.Schedule.iconTileRadius, style: .continuous).fill(Tokens.Accent.brandSoft))
                VStack(alignment: .leading, spacing: 2) {
                    Text(title)
                        .textStyle(Typography.rowTitle)
                        .foregroundStyle(Tokens.Ink.primary)
                    Text(detail)
                        .textStyle(Typography.statLabel)
                        .foregroundStyle(Tokens.Ink.secondary)
                        .multilineTextAlignment(.leading)
                        .guidance()
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                RPIconView(icon: .chevronRight, size: Tokens.Icon.small)
                    .textStyle(Typography.pill)
                    .foregroundStyle(Tokens.Ink.secondary)
            }
            .padding(.horizontal, Tokens.Grouped.rowPadding)
            .padding(.vertical, Tokens.Spacing.tight)
            .frame(minHeight: Tokens.Grouped.rowHeight)
            .contentShape(Rectangle())
        }
        .buttonStyle(IconPressStyle())
    }
}
