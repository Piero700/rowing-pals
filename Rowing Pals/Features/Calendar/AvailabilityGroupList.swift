//
//  AvailabilityGroupList.swift
//  Rowing Pals
//

import SwiftUI

/// One group of the picked practice's Available list (decision 123): its header, then, when open,
/// a row per rower who can come with their side, or the COX pill for a cox, and a tick.
struct AvailabilityGroupList: View {
    let group: AvailabilityRules.ListGroup
    let isOpen: Bool
    let onToggle: () -> Void
    let onOpen: (UUID) -> Void

    private static let cardShape = RoundedRectangle(cornerRadius: Tokens.Radius.card, style: .continuous)

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            AvailabilityGroupHeader(group: group.group, trailing: "\(group.people.count) of \(group.size)",
                                    isOpen: isOpen, action: onToggle)
            if isOpen {
                VStack(spacing: 0) {
                    ForEach(Array(group.people.enumerated()), id: \.element.id) { index, person in
                        if index > 0 { AvailabilityRowDivider() }
                        row(person)
                    }
                }
                .background(Self.cardShape.fill(Tokens.Surface.card))
                .clipShape(Self.cardShape)
                .overlay { Self.cardShape.strokeBorder(Tokens.Surface.cardEdge, lineWidth: Tokens.Grouped.hairline) }
            }
        }
    }

    private func row(_ person: AnswerListCard.Person) -> some View {
        HStack(spacing: Tokens.Spacing.loose) {
            AvatarPlaceholder(diameter: Tokens.Size.rowIcon, name: person.member.displayName, userId: person.member.id)
            Text(person.member.displayName)
                .textStyle(Typography.rowTitle)
                .foregroundStyle(Tokens.Ink.primary)
                .lineLimit(1)
                .frame(maxWidth: .infinity, alignment: .leading)
            if person.member.side == .cox {
                CoxPill()
            } else if let detail = person.detail {
                Text(detail)
                    .textStyle(Typography.meta)
                    .foregroundStyle(Tokens.Ink.secondary)
                    .lineLimit(1)
            }
            Text("✓")
                .textStyle(Typography.rowTitle)
                .fontWeight(.bold)
                .foregroundStyle(Tokens.Accent.success)
                .accessibilityLabel("available")
        }
        .padding(.horizontal, Tokens.Spacing.card)
        .frame(minHeight: Tokens.Size.rowCompact)
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
        .asButton { onOpen(person.member.id) }
    }
}
