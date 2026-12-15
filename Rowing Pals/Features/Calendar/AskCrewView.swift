//
//  AskCrewView.swift
//  Rowing Pals
//

import SwiftUI

/// Ask for a crew (decision 131), a sheet from Who's available: the boat, who to ask — everyone who
/// hasn't answered is ticked to start with — and the words they'll get. Send alerts only them; their
/// answer is the session's own Available or Can't.
struct AskCrewView: View {
    let practice: Practice
    /// Everyone the session is for.
    let members: [ClubMember]
    let responses: [PracticeResponse]
    let calendar: Calendar
    let onSent: () -> Void

    @Environment(\.dismiss) private var dismiss
    @State private var boatType: BoatType = .eight
    @State private var picked: Set<UUID>
    @State private var isSending = false
    @State private var errorMessage: String?

    init(practice: Practice, members: [ClubMember], responses: [PracticeResponse], calendar: Calendar, onSent: @escaping () -> Void) {
        self.practice = practice
        self.members = members
        self.responses = responses
        self.calendar = calendar
        self.onSent = onSent
        _picked = State(initialValue: CrewRequestRules.startingPicks(members: members, responses: responses))
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Tokens.Grouped.groupGap) {
                GroupedSection(header: "Boat") {
                    GroupedChipsRow {
                        ForEach(BoatType.allCases.reversed(), id: \.self) { type in
                            Button(type.label) { boatType = type }
                                .buttonStyle(.rpPill(isOn: boatType == type, minHeight: Tokens.Size.compactSegment))
                                .accessibilityLabel(CrewRequestRules.boat(type))
                                .accessibilityAddTraits(boatType == type ? .isSelected : [])
                        }
                    }
                }
                GroupedSection(header: "They get") {
                    Text("“\(CrewRequestRules.question(boatType, startsAt: practice.startsAt, now: Date(), calendar: calendar))”")
                        .textStyle(Typography.detail)
                        .tabularNumerals()
                        .foregroundStyle(Tokens.Ink.primary)
                        .fixedSize(horizontal: false, vertical: true)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(.horizontal, Tokens.Grouped.rowPadding)
                        .padding(.vertical, Tokens.Spacing.loose)
                }
                AskCrewPeople(members: members, responses: responses, picked: $picked)
                if let errorMessage { GroupedError(text: errorMessage) }
                Button {
                    Task { await send() }
                } label: {
                    if isSending {
                        ProgressView().tint(Tokens.Ink.onBrand)
                    } else {
                        Text(picked.isEmpty ? "Choose who to ask" : "Ask \(picked.count) rower\(picked.count == 1 ? "" : "s")")
                            .tabularNumerals()
                    }
                }
                .buttonStyle(.rpPrimary)
                .disabled(picked.isEmpty || isSending)
            }
            .padding(.horizontal, Tokens.Spacing.screen)
            .padding(.vertical, Tokens.Spacing.loose)
            .readableColumn()
        }
        .scrollIndicators(.hidden)
        .safeAreaInset(edge: .top, spacing: 0) { header }
        .background(Tokens.Base.ground)
    }

    private var header: some View {
        ZStack {
            HStack {
                Button("Cancel") { dismiss() }
                    .buttonStyle(.rpText)
                Spacer()
            }
            Text("Ask for a crew")
                .textStyle(Typography.navTitle)
                .foregroundStyle(Tokens.Ink.primary)
                .accessibilityAddTraits(.isHeader)
        }
        .padding(.horizontal, Tokens.Spacing.screen)
        .padding(.top, Tokens.Spacing.loose)
        .frame(minHeight: Tokens.Size.minTap)
        .background(Tokens.Base.ground)
    }

    private func send() async {
        isSending = true
        defer { isSending = false }
        do {
            try await CrewRequestService.ask(practiceId: practice.id, boatType: boatType, rowerIds: Array(picked))
            onSent()
            dismiss()
        } catch {
            errorMessage = "Couldn’t ask them. \(error.localizedDescription)"
        }
    }
}
