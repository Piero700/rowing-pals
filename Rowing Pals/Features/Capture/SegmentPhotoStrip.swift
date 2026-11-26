//
//  SegmentPhotoStrip.swift
//  Rowing Pals
//

import SwiftUI

/// A piece's monitor photos on Review: one full-width thumbnail, or several side by side that
/// scroll sideways. Tapping one opens the full-screen viewer at that photo. Thumbnails are small
/// decodes made once per set of photos; the full-size photos are decoded only when the viewer opens.
struct SegmentPhotoStrip: View {
    let photos: [Data]
    @State private var thumbs: [UIImage] = []
    @State private var viewer: PhotoViewerRequest?

    var body: some View {
        VStack(alignment: .leading, spacing: Tokens.Spacing.caption) {
            if thumbs.count == 1 {
                SegmentPhotoThumb(image: thumbs[0], width: nil) { open(0) }
            } else if thumbs.count > 1 {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: Tokens.Spacing.tight) {
                        ForEach(thumbs.indices, id: \.self) { position in
                            SegmentPhotoThumb(image: thumbs[position], width: Tokens.Size.segmentThumb * Tokens.Size.segmentThumbRatio) { open(position) }
                        }
                    }
                }
                Text("\(thumbs.count) photos")
                    .textStyle(Typography.statLabel)
                    .tabularNumerals()
                    .foregroundStyle(Tokens.Ink.secondary)
            }
        }
        // A photo is never edited in place, so a new count means a different set.
        .task(id: photos.count) {
            let data = photos
            let maxPixel = Tokens.Size.segmentThumb * Tokens.Size.thumbPixelScale * Tokens.Size.fullWidthThumbFactor
            thumbs = await Task.detached {
                data.compactMap { ThumbnailDecoder.thumbnail(from: $0, maxPixel: maxPixel) }
            }.value
        }
        .fullScreenCover(item: $viewer) { request in
            PhotoViewer(images: request.images, startIndex: request.startIndex)
        }
    }

    private func open(_ position: Int) {
        let images = photos.compactMap { UIImage(data: $0) }
        guard position < images.count else { return }
        viewer = PhotoViewerRequest(images: images, startIndex: position)
    }
}

/// One thumbnail: full width when `width` is nil.
struct SegmentPhotoThumb: View {
    let image: UIImage
    let width: CGFloat?
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Image(uiImage: image)
                .resizable()
                .scaledToFill()
                .frame(width: width)
                .frame(maxWidth: width == nil ? .infinity : nil)
                .frame(height: Tokens.Size.segmentThumb)
                .clipShape(RoundedRectangle(cornerRadius: Tokens.Radius.select, style: .continuous))
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Open photo")
    }
}
