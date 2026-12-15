//
//  SettingsBoatsSection.swift
//  Rowing Pals
//

import SwiftUI

/// Which boats the rower's Calendar shows: a cox's own or every boat going out (decision 131); for a
/// coach, owner, co-owner or admin who rows, theirs or the whole club's water sessions (decision 79).
struct SettingsBoatsSection: View {
    let viewer: ViewerContext.Snapshot
    @Binding var scope: WaterCalendarScope

    var body: some View {
        let isCox = WaterCalendarScope.isCoxOnly(isCoach: viewer.isCoach, clubRole: viewer.clubRole, side: viewer.side)
        SettingsGroup(title: "Boats") {
            SettingsStackedRow(title: isCox ? "Boats in Calendar" : "Water sessions in Calendar",
                               subtitle: isCox ? "Just the boat you’re in, or every boat going out."
                                   : "Just the ones you’re in, or every water session in the club.") {
                PillSegmentedControl(options: WaterCalendarScope.allCases.map { isCox ? $0.coxLabel : $0.label }, selection: Binding(
                    get: { WaterCalendarScope.allCases.firstIndex(of: scope) ?? 0 },
                    set: { scope = WaterCalendarScope.allCases[$0] }
                ), compact: true)
            }
        }
    }
}
