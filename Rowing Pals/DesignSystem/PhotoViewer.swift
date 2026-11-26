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

/// One zoomable photo. It drops back to 1x when it stops being the current page.
struct PhotoViewerPage: View {
    let image: UIImage
    let isCurrent: Bool
    @Binding var isZoomed: Bool
    @State private var scale: CGFloat = 1
    @State private var settledScale: CGFloat = 1
    @State private var offset: CGSize = .zero
    @State private var settledOffset: CGSize = .zero

    var body: some View {
        GeometryReader { proxy in
            Image(uiImage: image)
                .resizable()
                .scaledToFit()
                .scaleEffect(scale)
                .offset(offset)
                .frame(width: proxy.size.width, height: proxy.size.height)
                .contentShape(Rectangle())
                .gesture(magnify(in: proxy.size))
                .gesture(pan(in: proxy.size), isEnabled: settledScale > 1)
                .onTapGesture(count: 2) { toggleZoom(in: proxy.size) }
        }
        .onChange(of: isCurrent) { _, current in
            if !current { reset() }
        }
        .accessibilityLabel("Photo")
    }

    /// The photo as drawn at 1x: scaled to fit inside `container`.
    private func fittedSize(in container: CGSize) -> CGSize {
        guard image.size.width > 0, image.size.height > 0 else { return container }
        let ratio = min(container.width / image.size.width, container.height / image.size.height)
        return CGSize(width: image.size.width * ratio, height: image.size.height * ratio)
    }

    /// `proposed` pulled back so no edge of the zoomed photo passes the matching screen edge.
    private func clamped(_ proposed: CGSize, scale: CGFloat, in container: CGSize) -> CGSize {
        let fitted = fittedSize(in: container)
        let limitX = max(0, (fitted.width * scale - container.width) / 2)
        let limitY = max(0, (fitted.height * scale - container.height) / 2)
        return CGSize(width: min(max(proposed.width, -limitX), limitX),
                      height: min(max(proposed.height, -limitY), limitY))
    }

    private func magnify(in container: CGSize) -> some Gesture {
        MagnifyGesture()
            .onChanged { value in
                scale = clampedScale(settledScale * value.magnification)
                offset = clamped(settledOffset, scale: scale, in: container)
                if isCurrent { isZoomed = scale > 1 }
            }
            .onEnded { _ in settle(at: scale, in: container) }
    }

    private func pan(in container: CGSize) -> some Gesture {
        DragGesture()
            .onChanged { value in
                offset = clamped(CGSize(width: settledOffset.width + value.translation.width,
                                        height: settledOffset.height + value.translation.height),
                                 scale: scale, in: container)
            }
            .onEnded { _ in settledOffset = offset }
    }

    private func toggleZoom(in container: CGSize) {
        withAnimation(Tokens.Motion.photoZoom) {
            settle(at: settledScale > 1 ? 1 : Tokens.Size.photoDoubleTapZoom, in: container)
        }
    }

    private func settle(at newScale: CGFloat, in container: CGSize) {
        let value = clampedScale(newScale)
        scale = value
        settledScale = value
        offset = value <= 1 ? .zero : clamped(settledOffset, scale: value, in: container)
        settledOffset = offset
        if isCurrent { isZoomed = value > 1 }
    }

    private func reset() {
        scale = 1
        settledScale = 1
        offset = .zero
        settledOffset = .zero
    }

    private func clampedScale(_ value: CGFloat) -> CGFloat {
        min(max(value, 1), Tokens.Size.photoMaxZoom)
    }
}
