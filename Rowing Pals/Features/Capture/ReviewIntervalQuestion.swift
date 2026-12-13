//
//  ReviewIntervalQuestion.swift
//  Rowing Pals
//

import SwiftUI

/// "Intervals or one piece?" on a photographed piece on Review (user, 2026-12-13: "It should ask me
/// whether these are intervals, similar to how it asks if its a test"). It says what the photos
/// were read as, so the rower knows whether the reps were found, and Yes or No settles it. Once
/// answered it becomes an Intervals switch, to change it again. An interval workout's reps go on
/// the leaderboards, never its total: the rests break it up.
struct ReviewIntervalQuestion: View {
    @Binding var segment: DraftSegment

    var body: some View {
        if segment.intervalAnswered {
            ReviewIntervalSwitch(segment: $segment)
        } else {
            ReviewIntervalAsk(segment: $segment)
        }
    }
}
