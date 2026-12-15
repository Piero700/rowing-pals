//
//  CrewAnswerText.swift
//  Rowing Pals
//

import SwiftUI

/// "Available", "Can't" or "No answer", beside a rower asked for a crew (decision 131).
struct CrewAnswerText: View {
    let answer: PracticeAnswer?

    var body: some View {
        Text(answer == .going ? "Available" : answer == .cant ? "Can’t" : "No answer")
            .textStyle(Typography.statLabel)
            .foregroundStyle(answer == .going ? Tokens.Accent.success : Tokens.Ink.secondary)
    }
}
