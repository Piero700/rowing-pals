//
//  BoatListTile.swift
//  Rowing Pals
//

import SwiftUI

/// One boat in the wide Boats list (decision 118): its name and type, how it stands ("Full · avg 2k
/// 6:40", "2 seats empty", "Used 3 times"), Sent or Not sent for a session's boat, and "Not saved"
/// while it has unsaved changes. The chosen boat has the brand edge, as a chosen card beside its
/// detail does.
struct BoatListTile: View {
    let name: String
    let type: BoatType
    let status: String
    /// Sent / Not sent for a session's boat; nil for a saved boat.
    let isSent: Bool?
    let isDirty: Bool
    let isSelected: Bool

    private static let shape = RoundedRectangle(cornerRadius: Tokens.Boat.cardRadius, style: .continuous)

    var body: some View {
        VStack(alignment: .leading, spacing: Tokens.Spacing.line) {
            HStack(alignment: .firstTextBaseline, spacing: Tokens.Spacing.caption) {
                Text(name)
                    .textStyle(Typography.rowTitle)
                    .foregroundStyle(Tokens.Ink.primary)
                    .multilineTextAlignment(.leading)
                    .fixedSize(horizontal: false, vertical: true)
                Spacer(minLength: 0)
                Text(type.label)
                    .textStyle(Typography.statLabel)
                    .monospacedDigit()
                    .foregroundStyle(Tokens.Ink.secondary)
            }
            Text(status)
                .textStyle(Typography.statLabel)
                .tabularNumerals()
                .foregroundStyle(Tokens.Ink.secondary)
                .fixedSize(horizontal: false, vertical: true)
            if isSent != nil || isDirty {
                HStack(spacing: Tokens.Spacing.chip) {
                    if let isSent {
                        Text(isSent ? "Sent" : "Not sent")
                            .foregroundStyle(isSent ? Tokens.Accent.success : Tokens.Ink.secondary)
                    }
                    if isDirty {
                        Text("Not saved")
                            .foregroundStyle(Tokens.Ink.primary)
                    }
                }
                .textStyle(Typography.chip)
            }
        }
        .padding(.horizontal, Tokens.Spacing.loose)
        .padding(.vertical, Tokens.Spacing.tight)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Self.shape.fill(Tokens.Surface.card))
        .overlay {
            Self.shape.strokeBorder(isSelected ? Tokens.Accent.brand : Tokens.Surface.cardEdge,
                                    lineWidth: isSelected ? Tokens.Wide.selectedEdge : Tokens.Grouped.hairline)
        }
        .contentShape(Self.shape)
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(isSelected ? .isSelected : [])
    }
}
