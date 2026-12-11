//
//  GreyTag.swift
//  Rowing Pals
//

import SwiftUI

/// A small grey word beside a name or number — ENTERED (typed in, not photographed) or EDITED
/// (numbers changed from what the photos read). Says something about the result, never a warning.
struct GreyTag: View {
    let text: String
    let accessibilityText: String

    var body: some View {
        Text(text)
            .textStyle(Typography.tag)
            .foregroundStyle(Tokens.Ink.secondary)
            .padding(.horizontal, Tokens.Tag.horizontalPadding)
            .padding(.vertical, Tokens.Tag.verticalPadding)
            .background {
                RoundedRectangle(cornerRadius: Tokens.Tag.cornerRadius, style: .continuous)
                    .fill(Tokens.Ink.primary.opacity(Tokens.Tag.fillOpacity))
            }
            .accessibilityLabel(accessibilityText)
    }

    /// Numbers changed from what the monitor photos read (user, 2026-12-11).
    static var edited: GreyTag { GreyTag(text: "EDITED", accessibilityText: "Edited: numbers changed from the photo") }
}
