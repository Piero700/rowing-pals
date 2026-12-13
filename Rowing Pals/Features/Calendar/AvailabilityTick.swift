//
//  AvailabilityTick.swift
//  Rowing Pals
//

import SwiftUI

/// One square of the week grid (decision 123): ✓ available, ✗ can't, – no answer, empty when the
/// rower isn't invited to that practice.
struct AvailabilityTick: View {
    let cell: AvailabilityRules.Cell

    var body: some View {
        Text(Self.mark(cell))
            .textStyle(Typography.rowTitle)
            .fontWeight(.bold)
            .foregroundStyle(colour)
    }

    private var colour: Color {
        switch cell {
        case .available: Tokens.Accent.success
        case .cant: Tokens.Ink.secondary
        case .noAnswer, .notInvited: Tokens.Surface.line
        }
    }

    static func mark(_ cell: AvailabilityRules.Cell) -> String {
        switch cell {
        case .available: "✓"
        case .cant: "✗"
        case .noAnswer: "–"
        case .notInvited: ""
        }
    }

    static func spoken(_ cell: AvailabilityRules.Cell) -> String {
        switch cell {
        case .available: "available"
        case .cant: "can’t"
        case .noAnswer: "no answer"
        case .notInvited: "not invited"
        }
    }
}
