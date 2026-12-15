//
//  RowerCalendarContent.swift
//  Rowing Pals
//

import SwiftUI

/// The rower's Calendar once loaded (decision 115): the answer banner, the month with the week
/// opened and how the club's weeks run, the picked day, the races and events coming up, and the
/// note about changing an answer.
struct RowerCalendarContent: View {
    let viewModel: RowerCalendarViewModel

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            if !viewModel.bannerOpen.isEmpty {
                RowerAnswerBanner(viewModel: viewModel)
                    .padding(.bottom, Tokens.Spacing.loose)
            } else if viewModel.practices.isEmpty && viewModel.water.isEmpty && viewModel.workouts.isEmpty {
                GuidedText("No sessions set for you yet.", hint: "When your coaches add sessions, they show here.")
                    .textStyle(Typography.meta)
                    .foregroundStyle(Tokens.Ink.secondary)
                    .padding(.horizontal, 4)
                    .padding(.bottom, Tokens.Spacing.loose)
            }

            RowerMonthCard(viewModel: viewModel) { RowerMonthKey() }
            Text(weeksNote)
                .textStyle(Typography.meta)
                .foregroundStyle(Tokens.Ink.secondary)
                .padding(.horizontal, 4)
                .padding(.top, Tokens.Spacing.tight)
                .guidance()

            RowerDayCard(viewModel: viewModel)
                .padding(.top, Tokens.Spacing.group)

            if viewModel.isCox {
                CoxBoatsCard(viewModel: viewModel)
                    .padding(.top, Tokens.Spacing.group)
            }

            racesSection

            Text("You can change an answer until the session starts. Your coaches see it straight away.")
                .textStyle(Typography.meta)
                .foregroundStyle(Tokens.Ink.secondary)
                .padding(.horizontal, 4)
                .padding(.top, Tokens.Spacing.loose)
                .guidance()
        }
    }

    /// "Riverside Boat Club’s weeks start on Monday. Tap a week to open it."
    private var weeksNote: String {
        let whose = viewModel.clubName.map { "\($0)’s weeks" } ?? "Weeks"
        return "\(whose) start on \(viewModel.weekStart.label). Tap a week to open it."
    }

    /// The races and events from today on, as before (decision 68).
    @ViewBuilder
    private var racesSection: some View {
        let todayText = WorkoutRules.dayText(viewModel.today, calendar: viewModel.calendar)
        let events = viewModel.events.filter { $0.lastDay >= todayText }
        if !events.isEmpty {
            SectionTitle("Races and events")
                .padding(.top, Tokens.Spacing.group)
            VStack(spacing: Tokens.Spacing.tight) {
                ForEach(events) { event in
                    RowerEventRow(event: event, viewModel: viewModel)
                        .padding(Tokens.Spacing.card)
                        .rowerCalendarCard()
                }
            }
        }
    }
}
