//
//  AnswerName.swift
//  Rowing Pals
//

import SwiftUI

/// A rower's name in a list of answers, with the reason or note they gave under it, in full (decision 133).
struct AnswerName: View {
    let person: AnswerListCard.Person

    var body: some View {
        VStack(alignment: .leading, spacing: Tokens.Spacing.line) {
            Text(person.member.displayName)
                .textStyle(Typography.rowTitle)
                .foregroundStyle(Tokens.Ink.primary)
                .lineLimit(1)
            if let note = person.note, !note.isEmpty {
                Text("“\(note)”")
                    .textStyle(Typography.meta)
                    .tabularNumerals()
                    .foregroundStyle(Tokens.Ink.secondary)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .padding(.vertical, Tokens.Spacing.tight)
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}
