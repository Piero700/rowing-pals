//
//  AvailabilityGroupHeader.swift
//  Rowing Pals
//

import SwiftUI

/// A group's heading on Who's available (decision 123): its colour, name, a count and a chevron;
/// tapping opens or closes the group.
struct AvailabilityGroupHeader: View {
    let group: RowerGroup
    /// "5 rowers" or "4 of 5".
    let trailing: String
    let isOpen: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: Tokens.Spacing.tight) {
                if let colour = group.colour {
                    Circle().fill(colour)
                        .frame(width: Tokens.Availability.groupDot, height: Tokens.Availability.groupDot)
                }
                Text(group.label)
                    .textStyle(Typography.sectionTitle)
                    .foregroundStyle(group.colour == nil ? Tokens.Ink.secondary : Tokens.Ink.primary)
                Spacer(minLength: 0)
                Text(trailing)
                    .textStyle(Typography.statLabel)
                    .tabularNumerals()
                    .foregroundStyle(Tokens.Ink.secondary)
                RPIconView(icon: .chevronRight, size: Tokens.Icon.small)
                    .foregroundStyle(Tokens.Ink.secondary)
                    .rotationEffect(.degrees(isOpen ? 90 : 0))
            }
            .padding(.horizontal, 4)
            .frame(minHeight: Tokens.Size.rowCompact)
            .contentShape(Rectangle())
        }
        .buttonStyle(IconPressStyle())
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(group.label), \(trailing)")
        .accessibilityValue(isOpen ? "expanded" : "collapsed")
        .accessibilityAddTraits(.isHeader)
    }
}
