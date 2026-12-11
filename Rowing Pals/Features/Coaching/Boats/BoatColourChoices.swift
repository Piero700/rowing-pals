//
//  BoatColourChoices.swift
//  Rowing Pals
//

import SwiftUI

/// A boat's colour choices (decision 87): none, the swatches, then Apple's colour picker for any
/// other colour. The phone lays them in a row that scrolls; the wide Boat card wraps them.
struct BoatColourChoices: View {
    let viewModel: CrewBoatViewModel

    var body: some View {
        Button {
            viewModel.colour = nil
        } label: {
            // A slashed circle: no colour.
            Circle()
                .strokeBorder(Tokens.Ink.secondary, lineWidth: 1.5)
                .overlay {
                    Rectangle()
                        .fill(Tokens.Ink.secondary)
                        .frame(width: 1.5, height: Tokens.Boat.swatch)
                        .rotationEffect(.degrees(45))
                }
                .clipShape(Circle())
                .frame(width: Tokens.Boat.swatch, height: Tokens.Boat.swatch)
                .padding(Tokens.Boat.swatchRing * 1.6)
                .overlay { if viewModel.colour == nil { ring } }
                .frame(minWidth: Tokens.Size.minTap, minHeight: Tokens.Size.minTap)
                .contentShape(Rectangle())
        }
        .buttonStyle(IconPressStyle())
        .accessibilityLabel("No colour")
        .accessibilityAddTraits(viewModel.colour == nil ? .isSelected : [])
        ForEach(BoatPalette.swatches) { swatch in
            let isOn = viewModel.colour == swatch.hex
            Button {
                viewModel.colour = swatch.hex
            } label: {
                Circle()
                    .fill(BoatPalette.color(swatch.hex) ?? Tokens.Surface.raised)
                    .overlay { Circle().strokeBorder(Tokens.Surface.cardEdge, lineWidth: Tokens.Grouped.hairline) }
                    .frame(width: Tokens.Boat.swatch, height: Tokens.Boat.swatch)
                    .padding(Tokens.Boat.swatchRing * 1.6)
                    .overlay { if isOn { ring } }
                    .frame(minWidth: Tokens.Size.minTap, minHeight: Tokens.Size.minTap)
                    .contentShape(Rectangle())
            }
            .buttonStyle(IconPressStyle())
            .accessibilityLabel(swatch.name)
            .accessibilityAddTraits(isOn ? .isSelected : [])
        }
        // Any other colour: Apple's picker, showing the boat's colour when it isn't a swatch.
        let isCustom = viewModel.colour != nil && !BoatPalette.swatches.contains { $0.hex == viewModel.colour }
        ColorPicker("Any colour", selection: Binding(
            get: { BoatPalette.color(viewModel.colour) ?? Tokens.Ink.primary },
            set: { viewModel.colour = BoatPalette.hex($0) }
        ), supportsOpacity: false)
        .labelsHidden()
        .frame(width: Tokens.Boat.swatch, height: Tokens.Boat.swatch)
        .padding(Tokens.Boat.swatchRing * 1.6)
        .overlay { if isCustom { ring } }
        .frame(minWidth: Tokens.Size.minTap, minHeight: Tokens.Size.minTap)
        .accessibilityLabel(isCustom ? "Custom colour, chosen" : "Any colour")
    }

    /// The ring round the chosen colour.
    private var ring: some View {
        Circle().strokeBorder(Tokens.Accent.brand, lineWidth: Tokens.Boat.swatchRing)
    }
}
