//
//  PlanSheetHeader.swift
//  Rowing Pals
//

import SwiftUI

/// Cancel, the title and Done across the top of a plan item's sheet (decision 116), as the set
/// workout's piece sheet.
struct PlanSheetHeader: View {
    let title: String
    let canSave: Bool
    let onDone: () -> Void

    @Environment(\.dismiss) private var dismiss

    var body: some View {
        ZStack {
            HStack {
                Button("Cancel") { dismiss() }
                    .buttonStyle(.rpText)
                Spacer()
                Button("Done", action: onDone)
                    .buttonStyle(.rpText)
                    .fontWeight(.semibold)
                    .disabled(!canSave)
            }
            Text(title)
                .textStyle(Typography.navTitle)
                .foregroundStyle(Tokens.Ink.primary)
                .accessibilityAddTraits(.isHeader)
        }
        .padding(.horizontal, Tokens.Spacing.screen)
        .padding(.top, Tokens.Spacing.loose)
        .frame(minHeight: Tokens.Size.minTap)
    }
}
