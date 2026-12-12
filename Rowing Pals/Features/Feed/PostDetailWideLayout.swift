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
