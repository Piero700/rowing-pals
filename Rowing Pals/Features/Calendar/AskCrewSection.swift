//
//  AskCrewSection.swift
//  Rowing Pals
//

import SwiftUI

/// Under the picked session on Who's available (decision 131): the requests already sent and their
/// answers, and Ask for a crew until the session starts.
struct AskCrewSection: View {
    let practice: Practice
    let viewModel: AvailabilityViewModel

    @State private var isAsking = false

    var body: some View {
        let members = viewModel.audienceMembers(for: practice)
        let responses = viewModel.responses[practice.id] ?? []
        VStack(alignment: .leading, spacing: Tokens.Spacing.loose) {
            ForEach(viewModel.crewRequests[practice.id] ?? []) { request in
                CrewRequestCard(request: request, members: viewModel.members, responses: responses)
            }
            if CalendarRules.canAnswer(practice, now: Date()) {
                Button { isAsking = true } label: {
                    Label("Ask for a crew", icon: .megaphone)
                }
                .buttonStyle(.rpGlass)
                FormFootnote("Sends an alert to the rowers you pick, for a boat you want to fill.")
                    .guidance()
            }
        }
        .sheet(isPresented: $isAsking) {
            AskCrewView(practice: practice, members: members, responses: responses, calendar: viewModel.calendar) {
                Task { await viewModel.load() }
            }
        }
    }
}
