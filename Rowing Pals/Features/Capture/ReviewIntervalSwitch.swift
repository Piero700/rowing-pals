//
//  ReviewIntervalSwitch.swift
//  Rowing Pals
//

import SwiftUI

/// After the intervals question is answered: an Intervals switch on the piece, to change it.
struct ReviewIntervalSwitch: View {
    @Binding var segment: DraftSegment

    var body: some View {
        Toggle(isOn: Binding(get: { segment.isInterval }, set: { segment.setInterval($0) })) {
            Text("Intervals")
                .textStyle(Typography.rowTitle)
                .foregroundStyle(Tokens.Ink.primary)
        }
        .tint(Tokens.Accent.brand)
        .frame(minHeight: Tokens.Size.minTap)
    }
}
