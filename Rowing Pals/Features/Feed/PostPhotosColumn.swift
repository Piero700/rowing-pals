//
//  PostPhotosColumn.swift
//  Rowing Pals
//

import SwiftUI

/// The photos column: the big photo swiping between every photo of the post with a dot for each
/// (user, 2026-12-13; it replaced the sideways strip of small photos), the selfie inset in its corner
/// on the first photo (tap to swap), the controls over it. Tapping a photo opens the zoomable
/// full-screen viewer on it.
struct PostPhotosColumn<Controls: View>: View {
    let viewModel: PostDetailViewModel
    @Binding var isSelfiePrimary: Bool
    @Binding var viewer: PhotoViewerRequest?
    private let controls: Controls
    @State private var page = 0

    init(viewModel: PostDetailViewModel, isSelfiePrimary: Binding<Bool>, viewer: Binding<PhotoViewerRequest?>,
         @ViewBuilder controls: () -> Controls) {
        self.viewModel = viewModel
        _isSelfiePrimary = isSelfiePrimary
        _viewer = viewer
        self.controls = controls()
    }

    private var monitorURL: URL? {
        viewModel.segments.first?.monitorPhotoPath.flatMap { viewModel.monitorURLs[$0] }
    }

    private var insetURL: URL? { isSelfiePrimary ? monitorURL : viewModel.selfieURL }

    var body: some View {
        ZStack(alignment: .topLeading) {
            // The photo fills a frame the column sets, never the other way round: a `.fill` image sized
            // by itself grows past the column and pushes the pane off the screen.
            PostPhotoPager(viewModel: viewModel, page: $page, isSelfiePrimary: isSelfiePrimary) { open($0) }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            if viewModel.selfieURL != nil, page == 0 {
                selfieInset
            }
            controls
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .clipShape(RoundedRectangle(cornerRadius: Tokens.Radius.card, style: .continuous))
    }

    /// Tap-to-swap, as on the folded screen.
    private var selfieInset: some View {
        Button {
            withAnimation(.snappy) { isSelfiePrimary.toggle() }
        } label: {
            CachedAsyncImage(url: insetURL) {
                PhotoPlaceholder(cornerRadius: Tokens.Radius.photo, caption: isSelfiePrimary ? "MONITOR" : "SELFIE")
            }
            .aspectRatio(contentMode: .fill)
            .frame(width: Tokens.Wide.postSelfieWidth, height: Tokens.Wide.postSelfieHeight)
            .clipShape(RoundedRectangle(cornerRadius: Tokens.Radius.photo, style: .continuous))
        }
        .buttonStyle(.plain)
        .accessibilityLabel(isSelfiePrimary ? "Show the monitor photo" : "Show the selfie")
        .padding(.leading, Tokens.Spacing.loose)
        .padding(.top, Tokens.Size.minTap + Tokens.Spacing.loose)
    }

    /// Loads the post's photos (from the cache where seen) and opens the viewer at the tapped one, able
    /// to page through every photo of the post, the selfie last.
    private func open(_ photo: PostDetailViewModel.PostPhoto) {
        let photos = viewModel.allPhotos
        Task {
            var images: [UIImage] = []
            var startIndex = 0
            for candidate in photos {
                guard let url = viewModel.url(for: candidate), let image = await ImageCache.shared.load(url) else { continue }
                if candidate == photo { startIndex = images.count }
                images.append(image)
            }
            guard !images.isEmpty else { return }
            viewer = PhotoViewerRequest(images: images, startIndex: startIndex)
        }
    }
}
