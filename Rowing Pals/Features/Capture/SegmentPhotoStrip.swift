//
//  SegmentPhotoStrip.swift
//  Rowing Pals
//

import SwiftUI

/// A piece's monitor photos on Review: one full-width thumbnail, or several side by side that
/// scroll sideways. Tapping one opens the full-screen viewer at that photo.
struct SegmentPhotoStrip: View {
    let photos: [Data]
    @State private var images: [UIImage]
    @State private var viewer: PhotoViewerRequest?

    init(photos: [Data]) {
        self.photos = photos
        _images = State(initialValue: photos.compactMap { UIImage(data: $0) })
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            if images.count == 1 {
                SegmentPhotoThumb(image: images[0], width: nil) { open(0) }
            } else if images.count > 1 {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: Tokens.Spacing.tight) {
                        ForEach(images.indices, id: \.self) { position in
                            SegmentPhotoThumb(image: images[position], width: Tokens.Size.segmentThumb * 3 / 4) { open(position) }
                        }
                    }
                }
                Text("\(images.count) photos")
                    .textStyle(Typography.statLabel)
                    .tabularNumerals()
                    .foregroundStyle(Tokens.Ink.secondary)
            }
        }
        .onChange(of: photos.count) { images = photos.compactMap { UIImage(data: $0) } }
        .fullScreenCover(item: $viewer) { request in
            PhotoViewer(images: request.images, startIndex: request.startIndex)
        }
    }

    private func open(_ position: Int) {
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
