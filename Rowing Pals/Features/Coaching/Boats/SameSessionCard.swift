//
//  SameSessionCard.swift
//  Rowing Pals
//

import SwiftUI

/// **Same session** on the wide screen (decision 118): the session's other boats, drawn small with
/// their crews and 2ks. Tap one to show it; drag a rower onto one of its seats, or from it onto the
/// boat above, to move rowers between the session's boats.
struct SameSessionCard: View {
    let sessionId: UUID
    let selected: BoatKey
    let viewModel: CoachBoatsViewModel
    let workspace: BoatsWorkspace
    let onChoose: (BoatKey) -> Void

    var body: some View {
        let others = (viewModel.boats[sessionId] ?? [])
            .sorted { $0.position < $1.position }
            .filter { BoatKey.session(session: sessionId, boat: $0.id) != selected }
        if !others.isEmpty {
            VStack(alignment: .leading, spacing: Tokens.Grouped.headerGap) {
                Text("Same session")
                    .textStyle(Typography.sectionTitle)
                    .foregroundStyle(Tokens.Ink.secondary)
                    .padding(.horizontal, Tokens.Grouped.rowPadding)
                    .accessibilityAddTraits(.isHeader)
                ForEach(others) { boat in
                    SameSessionBoat(boat: boat, key: .session(session: sessionId, boat: boat.id),
                                    viewModel: viewModel, workspace: workspace, onChoose: onChoose)
                }
                Text("Drag a rower onto any seat of these boats, or from them onto the boat above.")
                    .textStyle(Typography.statLabel)
                    .foregroundStyle(Tokens.Ink.secondary)
                    .padding(.horizontal, Tokens.Grouped.rowPadding)
                    .fixedSize(horizontal: false, vertical: true)
                    .guidance()
            }
        }
    }
}
