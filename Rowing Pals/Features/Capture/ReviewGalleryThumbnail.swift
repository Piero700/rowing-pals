//
//  ReviewGalleryThumbnail.swift
//  Rowing Pals
//

import SwiftUI

/// One environment photo on Review session: removable, or (press and hold) read as a monitor photo
/// if the guess was wrong.
struct ReviewGalleryThumbnail: View {
    let photo: ReviewSheetViewModel.GalleryPhoto
    let viewModel: ReviewSheetViewModel
    @State private var viewer: PhotoViewerRequest?
    @State private var thumb: UIImage?

    var body: some View {
        ZStack(alignment: .topTrailing) {
            if let image = thumb {
                Image(uiImage: image)
                    .resizable()
                    .scaledToFill()
                    .frame(width: Tokens.Size.galleryThumb, height: Tokens.Size.galleryThumb)
                    .clipShape(RoundedRectangle(cornerRadius: Tokens.Radius.input, style: .continuous))
                    .onTapGesture { openViewer() }
                    .accessibilityAddTraits(.isButton)
                    .contextMenu {
                        Button {
                            viewModel.readGalleryPhotoAsMonitor(photo.id)
                        } label: {
                            Label("Read as monitor photo", icon: .scan)
                        }
                        Button(role: .destructive) {
                            viewModel.removeGalleryPhoto(photo.id)
                        } label: {
                            Label("Remove photo", icon: .trash)
                        }
                    }
            }
            Button {
                viewModel.removeGalleryPhoto(photo.id)
            } label: {
                RPIconView(icon: .close, size: Tokens.Icon.small)
                    .textStyle(Typography.navLabel)
                    .foregroundStyle(.white)
                    .frame(width: 24, height: 24)
                    .background(Circle().fill(Color.black.opacity(0.6)))
                    // 44-pt tap area around the small visible circle.
                    .frame(width: 44, height: 44, alignment: .topTrailing)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Remove photo")
        }
        .task(id: photo.id) {
            let data = photo.jpeg
            let maxPixel = Tokens.Size.galleryThumb * Tokens.Size.thumbPixelScale
            thumb = await Task.detached { ThumbnailDecoder.thumbnail(from: data, maxPixel: maxPixel) }.value
        }
        .fullScreenCover(item: $viewer) { request in
            PhotoViewer(images: request.images, startIndex: request.startIndex)
        }
    }

    /// Every environment photo, opened at this one.
    private func openViewer() {
        let all = viewModel.galleryPhotos
        let images = all.compactMap { UIImage(data: $0.jpeg) }
        guard images.count == all.count, let start = all.firstIndex(where: { $0.id == photo.id }) else { return }
        viewer = PhotoViewerRequest(images: images, startIndex: start)
    }
}
