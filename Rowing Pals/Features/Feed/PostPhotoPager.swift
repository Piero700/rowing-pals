//
//  PostPhotoPager.swift
//  Rowing Pals
//

import SwiftUI

/// The open post's big photo, swiping between every photo of the post with a dot for each (user,
/// 2026-12-13): each screen of each piece in workout order, then the extra photos. It replaces the
/// small photos row that was under it. The first page shows the selfie instead when it's swapped in
/// (the inset sits on the post over the first page). Tapping a page opens the full-screen viewer on it.
///
/// The left edge is left to the swipe back (decision 61): a page swipe can't start there.
struct PostPhotoPager: View {
    let viewModel: PostDetailViewModel
    @Binding var page: Int
    let isSelfiePrimary: Bool
    /// From the bottom of the photo to the dots, clear of anything laid over the photo's foot.
    var dotsBottomInset: CGFloat = Tokens.PageDots.bottomInset
    let onOpen: (PostDetailViewModel.PostPhoto) -> Void

    private var photos: [PostDetailViewModel.PostPhoto] { viewModel.pagerPhotos }

    private var selfie: PostDetailViewModel.PostPhoto? {
        viewModel.allPhotos.first { $0.bucket == "selfies" }
    }

    /// What a page shows: the first is the selfie while it's swapped in.
    private func shown(_ index: Int) -> PostDetailViewModel.PostPhoto? {
        if index == 0, isSelfiePrimary, let selfie { return selfie }
        return photos.indices.contains(index) ? photos[index] : selfie
    }

    var body: some View {
        ZStack(alignment: .bottom) {
            TabView(selection: $page) {
                ForEach(0..<max(photos.count, 1), id: \.self) { index in
                    pageView(shown(index))
                        .tag(index)
                }
            }
            .tabViewStyle(.page(indexDisplayMode: .never))
            PageDots(count: photos.count, current: page)
                .padding(.bottom, dotsBottomInset)
        }
        .overlay(alignment: .leading) {
            // Touches starting at the very edge are the swipe back's, not the pager's.
            Color.clear
                .frame(width: Tokens.Size.swipeBackEdge)
                .contentShape(Rectangle())
        }
        .onChange(of: photos.count) { page = min(page, max(photos.count - 1, 0)) }
    }

    private func pageView(_ photo: PostDetailViewModel.PostPhoto?) -> some View {
        Color.clear
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .overlay {
                CachedAsyncImage(url: photo.flatMap { viewModel.url(for: $0) }) {
                    PhotoPlaceholder(cornerRadius: 0, caption: photo?.bucket == "selfies" ? "SELFIE" : "MONITOR PHOTO")
                }
                .aspectRatio(contentMode: .fill)
            }
            .clipped()
            .contentShape(Rectangle())
            .onTapGesture { if let photo { onOpen(photo) } }
            .accessibilityAddTraits(.isButton)
            .accessibilityLabel(photo?.caption.map { "Open photo, \($0.lowercased())" } ?? "Open photo")
    }
}
