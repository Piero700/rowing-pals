//
//  BoatSetupCard.swift
//  Rowing Pals
//

import SwiftUI

/// The wide screen's **Boat** card (decision 118): type, rigging and colour, the same choices as the
/// phone's crew page, wrapping onto more lines rather than scrolling sideways.
struct BoatSetupCard: View {
    let editor: CrewBoatViewModel

    private static let shape = RoundedRectangle(cornerRadius: Tokens.Grouped.radius, style: .continuous)

    var body: some View {
        VStack(alignment: .leading, spacing: Tokens.Spacing.tight) {
            Text("Boat")
                .textStyle(Typography.sectionTitle)
                .foregroundStyle(Tokens.Ink.secondary)
                .accessibilityAddTraits(.isHeader)
            WrapLayout(spacing: Tokens.Spacing.chip) {
                ForEach(BoatType.allCases, id: \.self) { type in
                    Button(type.label) { editor.type = type }
                        .buttonStyle(.rpPill(isOn: editor.type == type))
                        .monospacedDigit()
                }
            }
            if !editor.type.isSculling {
                FormLabel("Rigging")
                WrapLayout(spacing: Tokens.Spacing.chip) {
                    ForEach(Rigging.allCases, id: \.self) { rigging in
                        Button(rigging.label) { editor.rigging = rigging }
                            .buttonStyle(.rpPill(isOn: editor.rigging == rigging))
                    }
                }
                Text(editor.rigging == .custom
                     ? "Custom: tap ⇄ beside an oar to put it on the other side — for a bucket rig or any staggered setup."
                     : "Stroke-rigged: the stroke’s oar is on stroke side, then the seats alternate. Bow-rigged is the other way round.")
                    .textStyle(Typography.statLabel)
                    .foregroundStyle(Tokens.Ink.secondary)
                    .fixedSize(horizontal: false, vertical: true)
                    .guidance()
            }
            FormLabel("Colour")
            WrapLayout(spacing: 0) {
                BoatColourChoices(viewModel: editor)
            }
        }
        .padding(Tokens.Spacing.loose)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Self.shape.fill(Tokens.Surface.card))
        .overlay { Self.shape.strokeBorder(Tokens.Surface.cardEdge, lineWidth: Tokens.Grouped.hairline) }
    }
}
