//
//  PostDetailWideLayout.swift
//  Rowing Pals
//

import SwiftUI

/// The open post on a wide window (decision 118): the photos in one column, everything about the
/// session in the other, with the comment composer at the foot of that column so it never covers
/// the feed. The sections themselves are `PostDetailView`'s own, handed in, so the folded and
/// unfolded screens show exactly the same things.
struct PostDetailWideLayout<PhotoControls: View, Header: View, Info: View, Composer: View>: View {
    let viewModel: PostDetailViewModel
    @Binding var isSelfiePrimary: Bool
    private let photoControls: PhotoControls
    private let header: Header
    private let info: Info
    private let composer: Composer

    @State private var viewer: PhotoViewerRequest?
    @Environment(\.isDetailPane) private var isDetailPane
    @Environment(\.tabBarPlacement) private var tabBarPlacement

    init(viewModel: PostDetailViewModel, isSelfiePrimary: Binding<Bool>,
         @ViewBuilder photoControls: () -> PhotoControls, @ViewBuilder header: () -> Header,
         @ViewBuilder info: () -> Info, @ViewBuilder composer: () -> Composer) {
        self.viewModel = viewModel
        _isSelfiePrimary = isSelfiePrimary
        self.photoControls = photoControls()
        self.header = header()
        self.info = info()
        self.composer = composer()
    }

    var body: some View {
        HStack(alignment: .top, spacing: Tokens.Wide.paneGap) {
            PostPhotosColumn(viewModel: viewModel, isSelfiePrimary: $isSelfiePrimary, viewer: $viewer) {
                photoControls
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            infoColumn
                .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
        .padding(.horizontal, Tokens.Spacing.loose)
        .padding(.top, Tokens.Spacing.tight)
        .fullScreenCover(item: $viewer) { request in
            PhotoViewer(images: request.images, startIndex: request.startIndex)
        }
    }

    private var infoColumn: some View {
        VStack(spacing: 0) {
            ScrollView {
                VStack(alignment: .leading, spacing: Tokens.Spacing.loose) {
                    header
                    info
                }
                .padding(.bottom, Tokens.Spacing.loose)
            }
            .scrollIndicators(.hidden)
            composer
        }
        // Beside a feed with the tab bar along the bottom, the bar sits over the foot of this pane.
        .padding(.bottom, isDetailPane && tabBarPlacement == .bottom ? Tokens.Wide.postComposerClearance : 0)
    }
}

/// The photos column: the monitor photo tall, the selfie inset in its corner (tap to swap), the
/// controls over it, and a sideways strip of every photo under it. Tapping a photo opens the
/// zoomable full-screen viewer.
private struct PostPhotosColumn<Controls: View>: View {
    let viewModel: PostDetailViewModel
    @Binding var isSelfiePrimary: Bool
    @Binding var viewer: PhotoViewerRequest?
    private let controls: Controls

    init(viewModel: PostDetailViewModel, isSelfiePrimary: Binding<Bool>, viewer: Binding<PhotoViewerRequest?>,
         @ViewBuilder controls: () -> Controls) {
        self.viewModel = viewModel
        _isSelfiePrimary = isSelfiePrimary
        _viewer = viewer
        self.controls = controls()
    }

    /// Every photo the post has, in the order the viewer pages through them: the monitor photos,
    /// the extra ones, then the selfie.
    private var photoURLs: [URL] {
        let monitorPaths = viewModel.segments.compactMap(\.monitorPhotoPath) + viewModel.galleryPaths
        return monitorPaths.compactMap { viewModel.monitorURLs[$0] } + [viewModel.selfieURL].compactMap { $0 }
    }

    private var monitorURL: URL? {
        viewModel.segments.first?.monitorPhotoPath.flatMap { viewModel.monitorURLs[$0] }
    }

    private var primaryURL: URL? { isSelfiePrimary ? viewModel.selfieURL : monitorURL }
    private var insetURL: URL? { isSelfiePrimary ? monitorURL : viewModel.selfieURL }

    var body: some View {
        VStack(spacing: Tokens.Spacing.tight) {
            ZStack(alignment: .topLeading) {
                Button { open(primaryURL) } label: {
                    CachedAsyncImage(url: primaryURL) {
                        PhotoPlaceholder(cornerRadius: 0, caption: isSelfiePrimary ? "SELFIE" : "MONITOR PHOTO")
                    }
                    .aspectRatio(contentMode: .fill)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .clipped()
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Open photo")
                if viewModel.selfieURL != nil {
                    selfieInset
                }
                controls
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .clipShape(RoundedRectangle(cornerRadius: Tokens.Radius.card, style: .continuous))
            if photoURLs.count > 1 {
                strip
            }
        }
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

    private var strip: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: Tokens.Spacing.tight) {
                ForEach(Array(photoURLs.enumerated()), id: \.offset) { position, url in
                    Button { open(url) } label: {
                        CachedAsyncImage(url: url) {
                            PhotoPlaceholder(cornerRadius: Tokens.Radius.photo, caption: nil)
                        }
                        .aspectRatio(contentMode: .fill)
                        .frame(width: Tokens.Wide.postStripThumb, height: Tokens.Wide.postStripThumb)
                        .clipShape(RoundedRectangle(cornerRadius: Tokens.Radius.photo, style: .continuous))
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Open photo \(position + 1) of \(photoURLs.count)")
                }
            }
        }
        .frame(height: Tokens.Wide.postStripThumb)
    }

    /// Loads the post's photos (from the cache where seen) and opens the viewer at the tapped one.
    private func open(_ url: URL?) {
        let urls = photoURLs
        let start = url.flatMap { urls.firstIndex(of: $0) } ?? 0
        Task {
            var images: [UIImage] = []
            var startIndex = 0
            for (position, photo) in urls.enumerated() {
                guard let image = await ImageCache.shared.load(photo) else { continue }
                if position == start { startIndex = images.count }
                images.append(image)
            }
            guard !images.isEmpty else { return }
            viewer = PhotoViewerRequest(images: images, startIndex: startIndex)
        }
    }
}
