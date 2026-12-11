//
//  ReviewEditLoadState.swift
//  Rowing Pals
//

import SwiftUI

/// Over Edit post while the post loads, or when it couldn't be: a spinner, or why with Try again
/// and Close.
struct ReviewEditLoadState: View {
    let viewModel: ReviewSheetViewModel
    let onClose: () -> Void

    var body: some View {
        if viewModel.isLoadingPost || viewModel.loadError != nil {
            VStack(spacing: Tokens.Spacing.loose) {
                if let error = viewModel.loadError {
                    Text(error)
                        .textStyle(Typography.bodyV3)
                        .foregroundStyle(Tokens.System.error)
                        .multilineTextAlignment(.center)
                    Button("Try again") { Task { await viewModel.loadPostToEdit() } }
                        .buttonStyle(.rpPrimary)
                    Button("Close", action: onClose)
                        .buttonStyle(.rpGlass)
                } else {
                    ProgressView()
                    Text("Loading your post…")
                        .textStyle(Typography.meta)
                        .foregroundStyle(Tokens.Ink.secondary)
                }
            }
            .padding(Tokens.Spacing.screen)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(Tokens.Base.ground.ignoresSafeArea())
        }
    }
}
