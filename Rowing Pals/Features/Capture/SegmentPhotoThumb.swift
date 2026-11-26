//
//  SegmentPhotoThumb.swift
//  Rowing Pals
//

import SwiftUI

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
