//
//  CrewRequestCard.swift
//  Rowing Pals
//

import SwiftUI

/// One request for a crew on Who's available (decision 131): "Asked for an 8", how many can come, and
/// each rower asked with what they said — those who can first. Tap the heading to open or close it.
struct CrewRequestCard: View {
    let request: CrewRequest
    let members: [ClubMember]
    let responses: [PracticeResponse]

    @State private var isOpen: Bool

    init(request: CrewRequest, members: [ClubMember], responses: [PracticeResponse], isOpen: Bool = false) {
        self.request = request
        self.members = members
        self.responses = responses
        _isOpen = State(initialValue: isOpen)
    }

    private var people: [(member: ClubMember, answer: PracticeAnswer?)] {
        let rank: (PracticeAnswer?) -> Int = { $0 == .going ? 0 : $0 == nil ? 1 : 2 }
        return members.filter { request.rowerIds.contains($0.id) }
            .map { ($0, CrewRequestRules.answer(of: $0.id, in: responses)) }
            .enumerated()
            .sorted { (rank($0.element.1), $0.offset) < (rank($1.element.1), $1.offset) }
            .map(\.element)
    }

    var body: some View {
        GroupedSection {
            Button { isOpen.toggle() } label: {
                HStack(spacing: Tokens.Spacing.tight) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Asked for \(CrewRequestRules.boat(request.boatType))")
                            .textStyle(Typography.rowTitle)
                            .foregroundStyle(Tokens.Ink.primary)
                        Text(CrewRequestRules.summary(request, responses: responses))
                            .textStyle(Typography.statLabel)
                            .tabularNumerals()
                            .foregroundStyle(Tokens.Ink.secondary)
                    }
                    Spacer(minLength: 0)
                    RPIconView(icon: .chevronRight, size: Tokens.Icon.small)
                        .foregroundStyle(Tokens.Ink.secondary)
                        .rotationEffect(.degrees(isOpen ? 90 : 0))
                }
                .padding(.horizontal, Tokens.Grouped.rowPadding)
                .padding(.vertical, Tokens.Spacing.tight)
                .frame(minHeight: Tokens.Grouped.rowHeight)
                .contentShape(Rectangle())
            }
            .buttonStyle(IconPressStyle())
            .accessibilityValue(isOpen ? "expanded" : "collapsed")
            if isOpen {
                ForEach(people, id: \.member.id) { person in
                    GroupedDivider()
                    GroupedRow(label: person.member.displayName) { CrewAnswerText(answer: person.answer) }
                }
            }
        }
    }
}
