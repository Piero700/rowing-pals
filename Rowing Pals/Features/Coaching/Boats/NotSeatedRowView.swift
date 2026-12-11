//
//  NotSeatedRowView.swift
//  Rowing Pals
//

import SwiftUI

/// One rower in the wide screen's Not seated column (decision 118): their name with their predicted
/// 2k on the right, then "Senior · Bow side · Going". Names wrap rather than being cut. A faded row
/// (can't make it) does nothing when tapped.
struct NotSeatedRowView: View {
    let row: CrewBoatViewModel.NotSeatedRow
    let isFaded: Bool
    let onTap: (() -> Void)?

    var body: some View {
        Button {
            onTap?()
        } label: {
            VStack(alignment: .leading, spacing: Tokens.Spacing.line) {
                HStack(alignment: .firstTextBaseline, spacing: Tokens.Spacing.tight) {
                    Text(row.member.displayName)
                        .textStyle(Typography.rowTitle)
                        .foregroundStyle(Tokens.Ink.primary)
                        .multilineTextAlignment(.leading)
                        .fixedSize(horizontal: false, vertical: true)
                    Spacer(minLength: 0)
                    if let time = row.time {
                        Text(time)
                            .textStyle(Typography.meta)
                            .monospacedDigit()
                            .foregroundStyle(Tokens.Accent.records)
                    }
                }
                let line = [row.detail, row.answer ?? ""].filter { !$0.isEmpty }.joined(separator: " · ")
                if !line.isEmpty {
                    Text(line)
                        .textStyle(Typography.statLabel)
                        .foregroundStyle(Tokens.Ink.secondary)
                        .multilineTextAlignment(.leading)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
            .padding(.horizontal, Tokens.Spacing.loose)
            .padding(.vertical, Tokens.Spacing.tight)
            .frame(maxWidth: .infinity, minHeight: Tokens.Grouped.rowHeight, alignment: .leading)
            .contentShape(Rectangle())
        }
        .buttonStyle(IconPressStyle())
        .disabled(onTap == nil)
        .opacity(isFaded ? Tokens.Wide.unavailableOpacity : 1)
        .accessibilityHint(onTap == nil ? "" : "Puts them in the chosen seat")
    }
}
