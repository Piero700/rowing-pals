//
//  CrewAveragesCard.swift
//  Rowing Pals
//

import SwiftUI

/// The wide screen's **Crew** card (decision 118): the average predicted 2k of the whole crew, and of
/// bow side and stroke side (not for sculls), counting only seated rowers with a prediction.
struct CrewAveragesCard: View {
    let averages: CrewRules.Averages
    let isSculling: Bool

    var body: some View {
        GroupedSection(header: "Crew") {
            row("Average 2k", averages.crew, isMain: true)
            if !isSculling {
                GroupedDivider()
                row("Bow side", averages.bow, isMain: false)
                GroupedDivider()
                row("Stroke side", averages.stroke, isMain: false)
            }
        }
    }

    private func row(_ label: String, _ value: String, isMain: Bool) -> some View {
        GroupedRow(label: label) {
            Text(value)
                .textStyle(Typography.detail)
                .monospacedDigit()
                .foregroundStyle(isMain ? Tokens.Accent.records : Tokens.Ink.secondary)
        }
        .accessibilityElement(children: .combine)
    }
}
