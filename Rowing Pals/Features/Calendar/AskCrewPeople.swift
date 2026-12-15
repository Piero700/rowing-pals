//
//  AskCrewPeople.swift
//  Rowing Pals
//

import SwiftUI

/// Who to ask for a crew (decision 131): a card per group, each rower with what they've said for this
/// session and a tick box; the group's name ticks or clears the whole group.
struct AskCrewPeople: View {
    let members: [ClubMember]
    let responses: [PracticeResponse]
    @Binding var picked: Set<UUID>

    var body: some View {
        VStack(alignment: .leading, spacing: Tokens.Grouped.groupGap) {
            if members.isEmpty {
                GroupedNote(text: "Nobody is in the squads this session is for.")
            }
            ForEach(RowerGroup.allCases) { group in
                let people = members.filter { $0.group == group }
                if !people.isEmpty {
                    VStack(alignment: .leading, spacing: Tokens.Grouped.headerGap) {
                        heading(group, people)
                        GroupedSection {
                            ForEach(Array(people.enumerated()), id: \.element.id) { index, member in
                                if index > 0 { GroupedDivider() }
                                row(member)
                            }
                        }
                    }
                }
            }
        }
    }

    private func heading(_ group: RowerGroup, _ people: [ClubMember]) -> some View {
        let ids = Set(people.map(\.id))
        let all = ids.isSubset(of: picked)
        return HStack {
            Text(group.label)
                .textStyle(Typography.sectionTitle)
                .foregroundStyle(Tokens.Ink.secondary)
                .accessibilityAddTraits(.isHeader)
            Spacer(minLength: 0)
            Button(all ? "Clear" : "Tick all") {
                if all { picked.subtract(ids) } else { picked.formUnion(ids) }
            }
            .buttonStyle(.rpText)
            .accessibilityLabel("\(all ? "Clear" : "Tick all"), \(group.label)")
        }
        .padding(.horizontal, Tokens.Grouped.rowPadding)
    }

    private func row(_ member: ClubMember) -> some View {
        let isPicked = picked.contains(member.id)
        return Button {
            picked.formSymmetricDifference([member.id])
        } label: {
            HStack(spacing: Tokens.Spacing.tight) {
                RPIconView(icon: isPicked ? .checkboxOn : .checkbox, size: Tokens.Icon.detail)
                    .foregroundStyle(isPicked ? Tokens.Accent.brand : Tokens.Ink.secondary)
                Text(member.displayName)
                    .textStyle(Typography.detail)
                    .foregroundStyle(Tokens.Ink.primary)
                    .lineLimit(1)
                if member.side == .cox { CoxPill() }
                Spacer(minLength: Tokens.Spacing.tight)
                CrewAnswerText(answer: CrewRequestRules.answer(of: member.id, in: responses))
            }
            .padding(.horizontal, Tokens.Grouped.rowPadding)
            .frame(minHeight: Tokens.Grouped.rowHeight)
            .contentShape(Rectangle())
        }
        .buttonStyle(IconPressStyle())
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(isPicked ? .isSelected : [])
    }
}
