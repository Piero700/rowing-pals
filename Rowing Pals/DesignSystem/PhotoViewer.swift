//
//  PhotoViewer.swift
//  Rowing Pals
//

import SwiftUI

/// Full-screen photo pager: swipe between photos, pinch or double-tap to zoom, ✕ top right,
/// swipe from the left edge to close. Present it with `.fullScreenCover`.
struct PhotoViewer: View {
    let images: [UIImage]
    @State private var index: Int
    @State private var isZoomed = false
    @Environment(\.dismiss) private var dismiss

    init(images: [UIImage], startIndex: Int) {
        self.images = images
        _index = State(initialValue: min(max(startIndex, 0), max(images.count - 1, 0)))
    }

    var body: some View {
        ZStack(alignment: .topTrailing) {
            Tokens.PhotoViewer.ground.ignoresSafeArea()
            TabView(selection: $index) {
                ForEach(images.indices, id: \.self) { position in
                    PhotoViewerPage(image: images[position], isCurrent: position == index, isZoomed: $isZoomed)
                        .tag(position)
                }
            }
            .tabViewStyle(.page(indexDisplayMode: .never))
            // A zoomed photo is panned, not paged.
            .scrollDisabled(isZoomed)
            .ignoresSafeArea()
            Button { dismiss() } label: {
                RPIconView(icon: .close, size: Tokens.Icon.small)
                    .textStyle(Typography.navLabel)
                    .foregroundStyle(Tokens.PhotoViewer.foreground)
                    .frame(width: Tokens.Size.minTap, height: Tokens.Size.minTap)
                    .background(Circle().fill(Tokens.PhotoViewer.closeFill))
                    .contentShape(Circle())
            }
            .buttonStyle(.plain)
            .padding(Tokens.Spacing.loose)
            .accessibilityLabel("Close")
            if images.count > 1 {
                Text("\(index + 1) of \(images.count)")
                    .textStyle(Typography.statLabel)
                    .tabularNumerals()
                    .foregroundStyle(Tokens.PhotoViewer.foreground)
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottom)
                    .padding(.bottom, Tokens.Spacing.loose)
                    .allowsHitTesting(false)
            }
        }
        .edgeSwipeToDismiss()
        .onChange(of: index) { isZoomed = false }
    }
}
