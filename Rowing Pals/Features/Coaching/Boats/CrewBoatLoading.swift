//
//  CrewBoatLoading.swift
//  Rowing Pals
//

import SwiftUI

/// The crew page while it decides which draft to edit and fetches it again (`CrewBoatRoute`): the
/// same header and spinner as `CrewBoatView` shows while a boat loads.
struct CrewBoatLoading: View {
    let isSessionBoat: Bool
    let onBack: () -> Void

    var body: some View {
        ScrollView {
            ProgressView()
                .frame(maxWidth: .infinity)
                .padding(.top, Tokens.Spacing.loadingTop)
        }
        .scrollIndicators(.hidden)
        .safeAreaInset(edge: .top, spacing: 0) {
            ScreenHeader(title: isSessionBoat ? "Boat" : "Saved boat", onBack: onBack)
        }
        .background(Tokens.Base.ground)
        .toolbar(.hidden, for: .navigationBar)
    }
}
