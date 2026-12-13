//
//  CoachCalendarView.swift
//  Rowing Pals
//

import SwiftUI

/// The coach version's **Calendar** tab (CoachCalendar; decisions 39, 68, 69), in place of the old
/// Practices list: the month, then the chosen day — its practices with who's available and Take
/// register, its land sessions and races — with Add for a practice, land session, race or event.
/// Then next week's availability and the races coming up. Who's available sits top right.
/// On a wide window (decision 118) the month fills the height with each day's sessions named, and
/// the chosen day and the rest sit in a column beside it.
struct CoachCalendarView: View {
    var reselects = 0
    /// Bumped by the coach app when a screen it opened closes.
    var refreshes = 0

    @State private var viewModel = CoachCalendarViewModel()
    @State private var addingTo: AddTarget?
    @State private var chosenRoute: AppRoute?
    @Environment(\.navigate) private var navigate
    /// The tab bar along the bottom or on the right decides the room left below the last row.
    @Environment(\.tabBarPlacement) private var tabBarPlacement
    @Environment(\.layoutWidth) private var layoutWidth

    private struct AddTarget: Identifiable {
        let day: Date
        var id: Date { day }
    }

    /// Challenges and erg events on now and coming up (decision 91).
    @State private var challenges = CoachChallengesModel()

    var body: some View {
        Group {
            if layoutWidth == .wide {
                CoachCalendarWideView(viewModel: viewModel, challenges: challenges) { addingTo = AddTarget(day: $0) }
            } else {
                compactBody
            }
        }
        .safeAreaInset(edge: .top, spacing: 0) {
            CoachTabHeader(title: "Calendar") {
                GlassIconButton(icon: .share, accessibilityLabel: "Share week") { navigate(.shareWeek) }
                GlassIconButton(icon: .peopleCheck, accessibilityLabel: "Who’s available") {
                    navigate(.availability)
                }
            }
        }
        .background(Tokens.Base.ground)
        .ignoresSafeArea(edges: .bottom)
        .task { await viewModel.load() }
        .task { await challenges.load() }
        .onReceive(NotificationCenter.default.publisher(for: .challengesChanged)) { _ in
            Task { await challenges.load() }
        }
        .onChange(of: refreshes) { Task { await viewModel.load() } }
        // A tap on the tab refreshes the wide page too; the compact scroll view does it itself.
        .onChange(of: reselects) { if layoutWidth == .wide { Task { await viewModel.load() } } }
        .onReceive(NotificationCenter.default.publisher(for: .calendarChanged)) { _ in
            Task { await viewModel.load() }
        }
        .onReceive(NotificationCenter.default.publisher(for: .boatsChanged)) { _ in
            Task { await viewModel.load() }
        }
        .onReceive(NotificationCenter.default.publisher(for: .announcementsChanged)) { _ in
            Task { await viewModel.load() }
        }
        .sheet(item: $addingTo, onDismiss: {
            if let route = chosenRoute {
                chosenRoute = nil
                navigate(route)
            }
        }) { target in
            CalendarAddSheet(day: target.day, calendar: viewModel.calendar) { route in
                chosenRoute = route
                addingTo = nil
            }
        }
    }

    /// The phone's page, as it always was: one scroll of month, day, and the rest.
    private var compactBody: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                MonthGridView(
                    month: viewModel.month,
                    grid: viewModel.grid,
                    selected: viewModel.selectedDay,
                    calendar: viewModel.calendar,
                    dots: { viewModel.dotCount(on: $0) },
                    hasEvent: { !viewModel.events(on: $0).isEmpty },
                    onSelect: { viewModel.selectedDay = $0 },
                    onMove: { viewModel.moveMonth(by: $0) }
                )

                if let error = viewModel.errorMessage {
                    Text(error)
                        .textStyle(Typography.meta)
                        .foregroundStyle(Tokens.System.error)
                        .padding(.horizontal, 4)
                        .padding(.top, Tokens.Spacing.loose)
                }

                if !viewModel.announcements.isEmpty {
                    CalendarAnnouncementsSection(viewModel: viewModel)
                }

                if !challenges.items.isEmpty {
                    CalendarChallengesSection(challenges: challenges)
                }

                ForEach(viewModel.shownDays, id: \.self) { day in
                    CalendarDaySection(day: day, viewModel: viewModel) { addingTo = AddTarget(day: $0) }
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
                    .padding(.horizontal, 4)
                    .padding(.top, Tokens.Spacing.loose)
                    .guidance()
                Color.clear.frame(height: tabBarPlacement.scrollBottom)
            }
            .padding(.horizontal, Tokens.Spacing.screen)
            .padding(.top, 4)
        }
        .scrollIndicators(.hidden)
        .scrollsToTopOnReselect(reselects) { await viewModel.load() }
        .tracksFloatingBar()
        .refreshable { await viewModel.load() }
    }
}
