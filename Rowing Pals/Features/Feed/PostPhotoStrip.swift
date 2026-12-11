//
//  PostPhotoStrip.swift
//  Rowing Pals
//

import SwiftUI

/// Every photo of a post beyond the big one, in a sideways strip: the next screens of each piece
/// (kept as evidence when screens were joined into one piece, user 2026-12-11), other pieces'
/// monitor photos and the extra photos. Tapping one opens it full screen to zoom.
struct PostPhotoStrip: View {
    let photos: [PostDetailViewModel.PostPhoto]
    let url: (PostDetailViewModel.PostPhoto) -> URL?
    let onOpen: (PostDetailViewModel.PostPhoto) -> Void

    var body: some View {
        if !photos.isEmpty {
            VStack(alignment: .leading, spacing: Tokens.Spacing.gap) {
                Text("MORE PHOTOS")
                    .textStyle(Typography.label)
                    .foregroundStyle(Tokens.Ink.secondary)
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(alignment: .top, spacing: Tokens.Spacing.gap) {
                        ForEach(photos) { photo in
                            PostPhotoThumb(photo: photo, url: url(photo)) { onOpen(photo) }
                        }
                    }
                }
                Text("Tap a photo to open it and zoom in.")
                    .textStyle(Typography.meta)
                    .foregroundStyle(Tokens.Ink.secondary)
                    .guidance()
            }
        }
    }
}

/// One photo in the strip, with what it is underneath ("MAIN · 2 OF 3").
private struct PostPhotoThumb: View {
    let photo: PostDetailViewModel.PostPhoto
    let url: URL?
    let onOpen: () -> Void

    var body: some View {
        Button(action: onOpen) {
            VStack(alignment: .leading, spacing: Tokens.Spacing.tight) {
                CachedAsyncImage(url: url) {
                    PhotoPlaceholder(cornerRadius: Tokens.Radius.photo, caption: nil)
                }
                .aspectRatio(contentMode: .fill)
                .frame(width: Tokens.Size.postStripPhoto, height: Tokens.Size.postStripPhoto)
                .clipShape(RoundedRectangle(cornerRadius: Tokens.Radius.photo, style: .continuous))
                if let caption = photo.caption {
                    Text(caption)
                        .textStyle(Typography.statLabel)
                        .tabularNumerals()
                        .foregroundStyle(Tokens.Ink.secondary)
                        .lineLimit(1)
                        .frame(width: Tokens.Size.postStripPhoto, alignment: .leading)
                }
            }
        }
        .buttonStyle(.plain)
        .accessibilityLabel(photo.caption.map { "Photo, \($0.lowercased())" } ?? "Photo")
        .accessibilityHint("Opens the photo full screen")
    }
}
