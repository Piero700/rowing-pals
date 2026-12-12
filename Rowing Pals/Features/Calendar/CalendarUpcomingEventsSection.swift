//
//  CalendarUpcomingEventsSection.swift
//  Rowing Pals
//

import SwiftUI

/// The races and events coming up, under the coach's Calendar.
struct CalendarUpcomingEventsSection: View {
    let viewModel: CoachCalendarViewModel

    var body: some View {
        SectionTitle("Races and events coming up")
            .padding(.top, Tokens.Spacing.group)
            .padding(.bottom, Tokens.Spacing.tight)
        VStack(spacing: Tokens.Spacing.tight) {
            ForEach(viewModel.upcomingEvents) { event in
                CalendarEventCard(event: event, viewModel: viewModel)
            }
        }
    }
}

