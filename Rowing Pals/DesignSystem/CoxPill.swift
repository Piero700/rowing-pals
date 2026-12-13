//
//  CoxPill.swift
//  Rowing Pals
//

import SwiftUI

/// "COX" as a small glass pill, so a cox stands out in a list of rowers (decision 123). Not brand
/// blue: it can't be tapped.
struct CoxPill: View {
    var body: some View {
        Text("Cox")
            .textStyle(Typography.tag)
            .foregroundStyle(Tokens.Ink.primary)
            .padding(.horizontal, Tokens.Spacing.tight)
            .frame(height: Tokens.Availability.coxPillHeight)
            .glassSurface(in: Capsule())
            .accessibilityLabel("Cox")
    }
}
