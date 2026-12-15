//
//  CoachCalendarWideView.swift
//  Rowing Pals
//

import SwiftUI

/// The coach's Calendar on a wide window (decision 118): the phone's month, drawn bigger to fill
/// the height on the left; the chosen day and everything under it (announcements,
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
            MonthFillGridView(viewModel: viewModel)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .padding(.bottom, tabBarPlacement.scrollBottom)
            dayColumn
                .frame(width: Tokens.Wide.calendarDayColumnWidth)
        }
        .padding(.horizontal, Tokens.Spacing.screen)
        .padding(.top, Tokens.Spacing.caption)
    }

    private var dayColumn: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                // The chosen day, and tomorrow too when today is chosen, as on the phone.
                ForEach(Array(viewModel.shownDays.enumerated()), id: \.element) { index, day in
                    if index == 0 {
                        CalendarDaySection(day: day, viewModel: viewModel, onAdd: onAdd, topPadding: 0,
                                           headingGap: Tokens.Spacing.gap)
                    } else {
                        CalendarDaySection(day: day, viewModel: viewModel, onAdd: onAdd,
                                           headingGap: Tokens.Spacing.gap)
                    }
                }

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
                Text("Tap a day to see it. Weekly practices fill in by themselves until their end date. Weeks start on \(viewModel.weekStart.label): change it in Settings.")
                    .textStyle(Typography.meta)
                    .foregroundStyle(Tokens.Ink.secondary)
                    .padding(.horizontal, Tokens.Spacing.caption)
                    .padding(.top, Tokens.Spacing.loose)
                    .guidance()
                Color.clear.frame(height: tabBarPlacement.scrollBottom)
            }
        }
        .scrollIndicators(.hidden)
        .tracksFloatingBar()
        .pullToRefresh { await viewModel.load() }
    }
}
