//
//  CalendarDaySection.swift
//  Rowing Pals
//

import SwiftUI

/// One day on the coach's Calendar: its heading with Add, then its practices (with who's available,
/// the boats and land sessions planned inside them, and Take register), land sessions and water
/// sessions on their own, and races.
struct CalendarDaySection: View {
    let day: Date
    let viewModel: CoachCalendarViewModel
    let onAdd: (Date) -> Void
    /// Above the heading: the page's gap between sections, or none when the day starts a column.
    var topPadding: CGFloat = Tokens.Spacing.group
    /// Wide: the least room kept between the heading and Add, the heading shrinking before it would
    /// touch. Nil on the phone, whose heading row is as it always was.
    var headingGap: CGFloat? = nil

    @Environment(\.navigate) private var navigate

    private static let cardShape = RoundedRectangle(cornerRadius: Tokens.Radius.card, style: .continuous)

    @ViewBuilder
    private var headingRow: some View {
        if let headingGap {
            HStack(spacing: headingGap) {
                SectionTitle(viewModel.heading(for: day))
                    .lineLimit(1)
                    .minimumScaleFactor(Tokens.Wide.calendarHeadingMinScale)
                Spacer(minLength: 0)
                addButton
            }
        } else {
            HStack {
                SectionTitle(viewModel.heading(for: day))
                Spacer(minLength: 0)
                addButton
            }
        }
    }

    private var addButton: some View {
        Button {
            onAdd(day)
        } label: {
            Label("Add", icon: .plus)
        }
        .buttonStyle(.rpPill(isOn: false))
    }


    var body: some View {
        headingRow
        .padding(.top, topPadding)
        .padding(.bottom, Tokens.Spacing.tight)

        let practices = viewModel.practices(on: day)
        let workouts = viewModel.otherWorkouts(on: day)
        let events = viewModel.events(on: day)
        let water = viewModel.waterSessions(on: day)
        if practices.isEmpty && workouts.isEmpty && events.isEmpty && water.isEmpty {
            Text(viewModel.hasLoaded ? "Nothing on. Tap Add to set a practice, a land or water session, a race or an event." : "Loading…")
                .textStyle(Typography.meta)
                .foregroundStyle(Tokens.Ink.secondary)
                .padding(.horizontal, 4)
        }
        VStack(spacing: Tokens.Spacing.tight) {
            ForEach(practices) { practice in
                practiceCard(practice, on: day)
            }
            ForEach(workouts) { workout in
                workoutCard(workout)
            }
            ForEach(water) { session in
                waterCard(session)
            }
            ForEach(events) { event in
                CalendarEventCard(event: event, viewModel: viewModel)
            }
        }
    }

    private func practiceCard(_ practice: Practice, on day: Date) -> some View {
        let calendar = viewModel.calendar
        let counts = viewModel.counts(for: practice)
        let canRegister = !practice.cancelled && calendar.startOfDay(for: practice.startsAt) <= viewModel.today
        return VStack(alignment: .leading, spacing: Tokens.Spacing.tight) {
            Button {
                navigate(.editPractice(practice.id))
            } label: {
                HStack(spacing: Tokens.Spacing.gap) {
                    timeColumn(practice.startsAt, practice.endsAt)
                    VStack(alignment: .leading, spacing: 1) {
                        HStack(spacing: Tokens.Spacing.gap) {
                            if practice.kind.hasPlan {
                                RPIconView(icon: .dumbbell, size: Tokens.Icon.small)
                                    .foregroundStyle(Tokens.Ink.secondary)
                            }
                            Text([practice.displayTitle, practice.place].compactMap { $0 }.joined(separator: " · "))
                                .textStyle(Typography.rowTitle)
                                .foregroundStyle(practice.cancelled ? Tokens.Ink.secondary : Tokens.Ink.primary)
                                .strikethrough(practice.cancelled)
                        }
                        Text([PlanRules.summary(practice), viewModel.squadText(for: practice), CalendarRules.repeatCaption(practice, calendar: calendar)].compactMap { $0 }.joined(separator: " · "))
                            .tabularNumerals()
                            .textStyle(Typography.statLabel)
                            .foregroundStyle(Tokens.Ink.secondary)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    RPIconView(icon: .chevronRight, size: Tokens.Icon.small)
                        .textStyle(Typography.pill)
                        .foregroundStyle(Tokens.Ink.secondary)
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(IconPressStyle())
            if practice.cancelled {
                chip("Cancelled")
            } else {
                HStack(spacing: 6) {
                    chip("\(counts.available) available")
                    chip("\(counts.cant) can’t")
                    chip("\(counts.noAnswer) no answer")
                }
            }
            // Only when something is planned inside, so other cards keep their spacing.
            if viewModel.hasInside(practice) {
                PracticeCardLinks(practice: practice, viewModel: viewModel)
                    // The last row's own height is the room under it.
                    .padding(.bottom, canRegister ? 0 : -Tokens.Spacing.card)
            }
            if canRegister {
                CardLinkRow(icon: .check, title: "Take register") { navigate(.register(practice.id)) }
                    .padding(.bottom, -Tokens.Spacing.card)
            }
        }
        .padding(Tokens.Spacing.card)
        .background(Self.cardShape.fill(Tokens.Surface.card))
        .overlay { Self.cardShape.strokeBorder(Tokens.Surface.cardEdge, lineWidth: Tokens.Grouped.hairline) }
    }

    private func workoutCard(_ workout: CoachWorkout) -> some View {
        Button {
            navigate(.workoutResults(workout.id))
        } label: {
            HStack(spacing: Tokens.Spacing.gap) {
                // The time column only when the workout has a start time; without one the title
                // starts at the card's edge instead of after an empty column.
                if let start = WorkoutRules.startDate(workout, calendar: viewModel.calendar) {
                    Text(CalendarRules.time(start, calendar: viewModel.calendar))
                        .textStyle(Typography.rowTitle)
                        .tabularNumerals()
                        .foregroundStyle(Tokens.Ink.primary)
                        .frame(width: Tokens.Schedule.timeColumn, alignment: .leading)
                }
                VStack(alignment: .leading, spacing: 1) {
                    Text("Land session · \(workout.title)")
                        .textStyle(Typography.rowTitle)
                        .foregroundStyle(Tokens.Ink.primary)
                    Text(workout.zone ?? "Erg workout")
                        .textStyle(Typography.statLabel)
                        .foregroundStyle(Tokens.Ink.secondary)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                // The notepad's button sits here, over the card (decision 96).
                Color.clear.frame(width: Tokens.Size.iconButton, height: Tokens.Size.iconButton)
            }
            .padding(Tokens.Spacing.card)
            .background(Self.cardShape.fill(Tokens.Surface.card))
            .overlay { Self.cardShape.strokeBorder(Tokens.Surface.cardEdge, lineWidth: Tokens.Grouped.hairline) }
            .contentShape(Self.cardShape)
        }
        .buttonStyle(IconPressStyle())
        .overlay(alignment: .trailing) {
            GlassIconButton(icon: .pencil, accessibilityLabel: "Notepad for \(workout.title)") {
                navigate(.notepad(workout.id))
            }
            .padding(.trailing, Tokens.Spacing.card)
        }
    }

    private func waterCard(_ session: WaterSession) -> some View {
        Button {
            navigate(.waterSession(session.id))
        } label: {
            HStack(spacing: Tokens.Spacing.gap) {
                Text(CalendarRules.time(session.startsAt, calendar: viewModel.calendar))
                    .textStyle(Typography.rowTitle)
                    .tabularNumerals()
                    .foregroundStyle(Tokens.Ink.primary)
                    .frame(width: Tokens.Schedule.timeColumn, alignment: .leading)
                VStack(alignment: .leading, spacing: 1) {
                    Text("Water · \(session.title)")
                        .textStyle(Typography.rowTitle)
                        .foregroundStyle(Tokens.Ink.primary)
                        .multilineTextAlignment(.leading)
                    Text(viewModel.boatsLine(for: session))
                        .textStyle(Typography.statLabel)
                        .tabularNumerals()
                        .foregroundStyle(Tokens.Ink.secondary)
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

    private func timeColumn(_ start: Date, _ end: Date) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(CalendarRules.time(start, calendar: viewModel.calendar))
                .textStyle(Typography.rowTitle)
                .foregroundStyle(Tokens.Ink.primary)
            Text(CalendarRules.time(end, calendar: viewModel.calendar))
                .textStyle(Typography.statLabel)
                .foregroundStyle(Tokens.Ink.secondary)
        }
        .tabularNumerals()
        .frame(width: Tokens.Schedule.timeColumn, alignment: .leading)
    }

    private func chip(_ text: String) -> some View {
        Text(text)
            .textStyle(Typography.chip)
            .tabularNumerals()
            .foregroundStyle(Tokens.Ink.primary)
            .padding(.horizontal, Tokens.Spacing.tight)
            .padding(.vertical, 3)
            .background(Capsule().fill(Tokens.Surface.raised))
    }
}
