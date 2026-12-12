//
//  CoachCalendarWideView.swift
//  Rowing Pals
//

import SwiftUI

/// The coach's Calendar on a wide window (decision 118): the month fills the height on the left,
/// every day naming its sessions; the chosen day and everything under it (announcements,
/// challenges, next week's availability, races coming up) scroll in a column on the right.
/// The chosen day and the month live in the view model, so folding and unfolding keep them.
struct CoachCalendarWideView: View {
    /// The tab bar along the bottom or on the right decides the room left below the last row.
    @Environment(\.tabBarPlacement) private var tabBarPlacement
    let viewModel: CoachCalendarViewModel
    let challenges: CoachChallengesModel
    let onAdd: (Date) -> Void

    var body: some View {
        HStack(alignment: .top, spacing: Tokens.Wide.paneGap) {
            VStack(spacing: Tokens.Spacing.tight) {
                monthHeading
                MonthFillGridView(viewModel: viewModel)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .padding(.bottom, tabBarPlacement.scrollBottom)
            dayColumn
                .frame(width: Tokens.Wide.sidePaneWidth)
        }
        .padding(.horizontal, Tokens.Spacing.screen)
        .padding(.top, Tokens.Spacing.caption)
    }

    private var monthHeading: some View {
        HStack(spacing: Tokens.Spacing.tight) {
            Text(CalendarRules.monthTitle(viewModel.month, calendar: viewModel.calendar))
                .textStyle(Typography.cardTitle)
                .foregroundStyle(Tokens.Ink.primary)
            Spacer(minLength: 0)
            GlassIconButton(icon: .chevronLeft, accessibilityLabel: "Previous month") { viewModel.moveMonth(by: -1) }
            Button("Today") { viewModel.goToToday() }
                .buttonStyle(.rpPill(isOn: false))
            GlassIconButton(icon: .chevronRight, accessibilityLabel: "Next month") { viewModel.moveMonth(by: 1) }
        }
    }

    private var dayColumn: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                CalendarDaySection(day: viewModel.calendar.startOfDay(for: viewModel.selectedDay), viewModel: viewModel, onAdd: onAdd, topPadding: 0)

                if let error = viewModel.errorMessage {
                    Text(error)
                        .textStyle(Typography.meta)
                        .foregroundStyle(Tokens.System.error)
                        .padding(.horizontal, Tokens.Spacing.caption)
                        .padding(.top, Tokens.Spacing.loose)
                }
                if !viewModel.announcements.isEmpty {
                    CalendarAnnouncementsSection(viewModel: viewModel)
                }
                if !challenges.items.isEmpty {
                    CalendarChallengesSection(challenges: challenges)
                }
                if let summary = viewModel.nextWeekSummary {
                    CalendarAvailabilityCard(summary: summary)
                }
                if !viewModel.upcomingEvents.isEmpty {
                    CalendarUpcomingEventsSection(viewModel: viewModel)
                }
                Color.clear.frame(height: tabBarPlacement.scrollBottom)
            }
        }
        .scrollIndicators(.hidden)
        .tracksFloatingBar()
        .refreshable { await viewModel.load() }
    }
}
