//
//  AvailabilityRowDivider.swift
//  Rowing Pals
//

import SwiftUI

/// The hairline between rows of a Who's available group card.
struct AvailabilityRowDivider: View {
    var body: some View {
        Rectangle().fill(Tokens.Surface.line).frame(height: Tokens.Grouped.hairline)
    }
}
