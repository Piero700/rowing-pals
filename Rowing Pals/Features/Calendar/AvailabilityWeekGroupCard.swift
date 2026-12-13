//
//  AvailabilityWeekGroupCard.swift
//  Rowing Pals
//

import SwiftUI

/// One group's week on Who's available (decision 123): the practices across the top (tap one to
/// pick it), a row of ticks per rower when the group is open, and how many can come at the foot.
struct AvailabilityWeekGroupCard: View {
    let group: AvailabilityRules.WeekGroup
    let practices: [Practice]
    let labels: [AvailabilityViewModel.ColumnLabel]
    /// "Mon 06:30" for each practice, for VoiceOver.
    let spoken: [String]
    let selectedId: UUID?
    let isOpen: Bool
    let onPick: (UUID) -> Void

    private static let cardShape = RoundedRectangle(cornerRadius: Tokens.Radius.card, style: .continuous)

    private var scrolls: Bool { practices.count > Tokens.Availability.maxFittedColumns }

    var body: some View {
        HStack(alignment: .top, spacing: 0) {
            names
            if scrolls {
                ScrollView(.horizontal) { ticks }.scrollIndicators(.hidden)
            } else {
                ticks
            }
        }
        .background(Self.cardShape.fill(Tokens.Surface.card))
        .clipShape(Self.cardShape)
        .overlay { Self.cardShape.strokeBorder(Tokens.Surface.cardEdge, lineWidth: Tokens.Grouped.hairline) }
    }

    private var names: some View {
        VStack(alignment: .leading, spacing: 0) {
            Color.clear.frame(height: Tokens.Availability.headingHeight)
            if isOpen {
                ForEach(group.rows) { row in
                    AvailabilityRowDivider()
                    Text(Self.shortName(row.member.displayName))
                        .textStyle(Typography.rowTitle)
                        .foregroundStyle(Tokens.Ink.primary)
                        .lineLimit(1)
                        .frame(height: Tokens.Availability.rowHeight)
                        .accessibilityHidden(true)
                }
            }
            AvailabilityRowDivider()
            Text("Can come")
                .textStyle(Typography.statLabel)
                .foregroundStyle(Tokens.Ink.secondary)
                .frame(height: Tokens.Availability.footHeight)
        }
        .padding(.leading, Tokens.Spacing.loose)
        .frame(width: Tokens.Availability.nameColumn, alignment: .leading)
        .background(alignment: .bottom) {
            Tokens.Surface.raised.frame(height: Tokens.Availability.footHeight)
        }
    }

    private var ticks: some View {
        VStack(spacing: 0) {
            HStack(spacing: 0) {
                ForEach(Array(practices.enumerated()), id: \.element.id) { index, practice in
                    Button { onPick(practice.id) } label: {
                        VStack(spacing: 0) {
                            Text(labels[index].day).textStyle(Typography.dayChip)
                            Text(labels[index].part).textStyle(Typography.dayNote)
                        }
                        .foregroundStyle(practice.id == selectedId ? Tokens.Accent.brand : Tokens.Ink.primary)
                        .frame(height: Tokens.Availability.headingHeight)
                        .column(scrolls)
                        .background(tint(practice))
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(IconPressStyle())
                    .accessibilityLabel("Show \(spoken[index])")
                }
            }
            if isOpen {
                ForEach(group.rows) { row in
                    AvailabilityRowDivider()
                    HStack(spacing: 0) {
                        ForEach(Array(row.cells.enumerated()), id: \.offset) { index, cell in
                            AvailabilityTick(cell: cell)
                                .frame(height: Tokens.Availability.rowHeight)
                                .column(scrolls)
                                .background(tint(practices[index]))
                                .accessibilityLabel("\(row.member.displayName), \(spoken[index]), \(AvailabilityTick.spoken(cell))")
                        }
                    }
                }
            }
            AvailabilityRowDivider()
            HStack(spacing: 0) {
                ForEach(Array(group.canCome.enumerated()), id: \.offset) { index, count in
                    Text("\(count)")
                        .textStyle(Typography.pill)
                        .tabularNumerals()
                        .foregroundStyle(Tokens.Ink.primary)
                        .frame(height: Tokens.Availability.footHeight)
                        .column(scrolls)
                        .background(tint(practices[index]))
                        .accessibilityLabel("\(count) \(group.group.label.lowercased()) can come \(spoken[index])")
                }
            }
            .background(Tokens.Surface.raised)
        }
    }

    private func tint(_ practice: Practice) -> Color {
        practice.id == selectedId ? Tokens.Accent.brandSoft : .clear
    }

    /// "Tom A." from "Tom Ashworth".
    static func shortName(_ name: String) -> String {
        let parts = name.split(separator: " ")
        guard parts.count > 1, let initial = parts.last?.first else { return name }
        return "\(parts[0]) \(initial)."
    }
}

private extension View {
    /// Shares the width when the columns fit; a fixed width when they scroll.
    @ViewBuilder func column(_ scrolls: Bool) -> some View {
        if scrolls {
            frame(width: Tokens.Availability.scrolledColumn)
        } else {
            frame(maxWidth: .infinity)
        }
    }
}
