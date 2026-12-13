//
//  PostDetailWideLayout.swift
//  Rowing Pals
//

import SwiftUI

/// The open post on a wide window (decision 118): the photos in one column, everything about the
/// session in the other. `PostDetailView` lays the comment composer over the foot of that column, so
/// it never covers the feed. The sections themselves are `PostDetailView`'s own, handed in, so the
/// folded and unfolded screens show exactly the same things.
struct PostDetailWideLayout<PhotoControls: View, Header: View, Info: View>: View {
    let viewModel: PostDetailViewModel
    @Binding var isSelfiePrimary: Bool
    /// Kept clear at the end of the right-hand column's scroll, under the composer.
    let composerHeight: CGFloat
    private let photoControls: PhotoControls
    private let header: Header
    private let info: Info

    @State private var viewer: PhotoViewerRequest?

    init(viewModel: PostDetailViewModel, isSelfiePrimary: Binding<Bool>, composerHeight: CGFloat,
         @ViewBuilder photoControls: () -> PhotoControls, @ViewBuilder header: () -> Header,
         @ViewBuilder info: () -> Info) {
        self.viewModel = viewModel
        _isSelfiePrimary = isSelfiePrimary
        self.composerHeight = composerHeight
        self.photoControls = photoControls()
        self.header = header()
        self.info = info()
    }

    var body: some View {
        // Each column gets a set share of the width, so neither a large photo nor a long line can
        // push the other past the screen's edge.
        GeometryReader { proxy in
            let inner = max(0, proxy.size.width - Tokens.Wide.paneGap)
            HStack(alignment: .top, spacing: Tokens.Wide.paneGap) {
                PostPhotosColumn(viewModel: viewModel, isSelfiePrimary: $isSelfiePrimary, viewer: $viewer) {
                    photoControls
                }
                .frame(width: inner * Tokens.Wide.postPhotoShare)
                .frame(maxHeight: .infinity)
                infoColumn
                    .frame(width: inner * (1 - Tokens.Wide.postPhotoShare))
                    .frame(maxHeight: .infinity)
            }
        }
        .padding(.horizontal, Tokens.Spacing.loose)
        .padding(.top, Tokens.Spacing.tight)
        .fullScreenCover(item: $viewer) { request in
            PhotoViewer(images: request.images, startIndex: request.startIndex)
        }
    }

    private var infoColumn: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Tokens.Spacing.loose) {
                header
                info
            }
            .padding(.bottom, Tokens.Spacing.loose + composerHeight)
        }
        .scrollIndicators(.hidden)
    }
}
