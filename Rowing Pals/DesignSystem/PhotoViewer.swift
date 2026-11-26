//
//  PhotoViewer.swift
//  Rowing Pals
//

import SwiftUI

/// What the viewer shows and where it opens. Photos are decoded once, when this is made.
struct PhotoViewerRequest: Identifiable {
    let id = UUID()
    let images: [UIImage]
    let startIndex: Int
}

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
                    PhotoViewerPage(image: images[position], isZoomed: position == index ? $isZoomed : .constant(false))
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
                    .foregroundStyle(.white)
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
                    .foregroundStyle(.white)
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottom)
                    .padding(.bottom, Tokens.Spacing.loose)
                    .allowsHitTesting(false)
            }
        }
        .edgeSwipeToDismiss()
        .onChange(of: index) { isZoomed = false }
    }
}

/// One zoomable photo.
struct PhotoViewerPage: View {
    let image: UIImage
    @Binding var isZoomed: Bool
    @State private var scale: CGFloat = 1
    @State private var settledScale: CGFloat = 1
    @State private var offset: CGSize = .zero
    @State private var settledOffset: CGSize = .zero

    var body: some View {
        Image(uiImage: image)
            .resizable()
            .scaledToFit()
            .scaleEffect(scale)
            .offset(offset)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .contentShape(Rectangle())
            .gesture(magnify)
            .gesture(pan, isEnabled: settledScale > 1)
            .onTapGesture(count: 2) { toggleZoom() }
            .accessibilityLabel("Photo")
    }

    private var magnify: some Gesture {
        MagnifyGesture()
            .onChanged { value in
                scale = clamped(settledScale * value.magnification)
                isZoomed = scale > 1
            }
            .onEnded { _ in settle(at: scale) }
    }

    private var pan: some Gesture {
        DragGesture()
            .onChanged { value in
                offset = CGSize(width: settledOffset.width + value.translation.width,
                                height: settledOffset.height + value.translation.height)
            }
            .onEnded { _ in settledOffset = offset }
    }

    private func toggleZoom() {
        withAnimation(.easeOut(duration: 0.2)) {
            settle(at: settledScale > 1 ? 1 : Tokens.Size.photoDoubleTapZoom)
        }
    }

    private func settle(at newScale: CGFloat) {
        let value = clamped(newScale)
        scale = value
        settledScale = value
        isZoomed = value > 1
        if value <= 1 {
            offset = .zero
            settledOffset = .zero
        }
    }

    private func clamped(_ value: CGFloat) -> CGFloat {
        min(max(value, 1), Tokens.Size.photoMaxZoom)
    }
}
