//
//  FeedWideSnapshotTests.swift
//  Rowing PalsTests
//

import SwiftUI
import Testing
@testable import Rowing_Pals

/// Renders the real Feed list beside the real open post, with sample posts, at the unfolded Duo's
/// window (867 pt wide after the right-hand strip, 669 pt tall), to check nothing is cut off without a
/// rower's account. Also the list alone at several widths, to measure what the phone's card needs.
/// Writes to $TMPDIR (or $RP_SNAPSHOT_DIR) as feed-wide-*.png.
@MainActor
struct FeedWideSnapshotTests {
    private static let size = CGSize(width: 867, height: 669)

    /// A monitor photo from the OCR samples, read straight from the repository.
    private static var monitorPhoto: URL {
        URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("docs/ocr-samples/IMG_0856.jpeg")
    }

    /// Puts the photo in the image cache first, so the views draw it at once.
    private static func cachePhoto() throws {
        let image = try #require(UIImage(contentsOfFile: monitorPhoto.path))
        ImageCache.shared.set(image, for: ImageCache.key(for: monitorPhoto))
    }

    private static func post(name: String, distance: Int, timeMs: Int, comments: Int, interval: Bool) -> FeedPost {
        let id = UUID()
        let viewer = UUID()
        let segment = FeedPost.Segment(
            id: UUID(), label: .main, position: 0, distanceM: distance, timeMs: timeMs,
            splitMs: timeMs * 500 / max(distance, 1), monitorPhotoPath: "monitor/\(id).jpg", isLead: true,
            isInterval: interval, repTimesMs: interval ? [94_400, 97_100, 101_900, 100_300, 98_800] : nil,
            repDistancesM: interval ? [500, 500, 500, 500, 500] : nil, repRates: interval ? [29, 30, 27, 28, 29] : nil)
        return FeedPost(
            id: id, userId: UUID(), type: .erg, caption: "Felt strong on the back half.",
            workoutLabel: interval ? "AT" : "UT2", totalDistanceM: distance, totalTimeMs: timeMs,
            avgSplitMs: timeMs * 500 / max(distance, 1), avgRate: 28, photoVerified: true, loggedLate: false,
            isNewPB: false, postedAt: Date().addingTimeInterval(-3_600),
            author: .init(displayName: name, category: .senior, gender: .female, avatarPath: nil,
                          club: .init(name: "Durham University Boat Club", isVerified: true)),
            segments: [segment], sessionPhotos: [],
            reactions: [.init(kind: "fire", userId: viewer), .init(kind: "clap", userId: UUID())],
            commentCounts: [.init(count: comments)])
    }

    private static var posts: [FeedPost] {
        [post(name: "Ravi Chakraborty-Wellington", distance: 2_500, timeMs: 496_100, comments: 128, interval: true),
         post(name: "Piero", distance: 12_345, timeMs: 3_000_000, comments: 3, interval: false)]
    }

    private static func feed(_ posts: [FeedPost]) -> FeedViewModel {
        let model = FeedViewModel()
        let urls = Dictionary(uniqueKeysWithValues: posts.compactMap { $0.pages.first?.path }.map { ($0, monitorPhoto) })
        model.seed(posts: posts, clubName: "Durham University Boat Club", photoURLs: urls)
        return model
    }

    private static func detail(for post: FeedPost) -> PostDetailViewModel {
        let model = PostDetailViewModel(sessionId: post.id)
        model.seed()
        model.author = .init(id: post.userId, displayName: post.author.displayName, category: .senior,
                             gender: .female, club: "Durham University Boat Club")
        model.caption = post.caption
        model.workoutLabel = post.workoutLabel
        model.totalDistanceM = post.totalDistanceM
        model.totalTimeMs = post.totalTimeMs
        model.avgSplitMs = post.avgSplitMs
        model.avgRate = post.avgRate
        model.photoVerified = true
        model.postedAt = post.postedAt
        let path = post.pages.first?.path ?? "monitor"
        model.segments = post.segments.map {
            PostDetailViewModel.DetailSegment(id: $0.id, label: $0.label, position: $0.position, distanceM: $0.distanceM,
                                              timeMs: $0.timeMs, splitMs: $0.splitMs, rate: 28,
                                              monitorPhotoPath: path, reps: $0.reps)
        }
        model.monitorURLs = [path: monitorPhoto]
        model.selfieURL = monitorPhoto
        model.thread.comments = [
            .init(id: UUID(), authorId: UUID(), authorName: "Coach J", body: "Strong last 500, keep the rate up.",
                  createdAt: Date().addingTimeInterval(-1_800)),
            .init(id: UUID(), authorId: UUID(), authorName: "Piero", body: "Nice one!", createdAt: Date())
        ]
        model.thread.hasLoaded = true
        return model
    }

    @Test func rendersFeedBesideTheOpenPost() throws {
        try Self.cachePhoto()
        let posts = Self.posts
        let split = HStack(alignment: .top, spacing: Tokens.Wide.paneGap) {
            FeedView(viewModel: Self.feed(posts))
                .frame(width: Tokens.Wide.feedListWidth)
                .environment(\.selectedDetailRoute, .post(posts[0].id))
            PostDetailView(viewModel: Self.detail(for: posts[0]))
                .environment(\.isDetailPane, true)
        }
        try Self.render(split, name: "split", size: Self.size)
        // The same post opened over the whole window (from a profile, say).
        try Self.render(PostDetailView(viewModel: Self.detail(for: posts[1])), name: "post-full", size: Self.size)
    }

    /// The phone's card at list widths, to pick `feedListWidth`.
    @Test func measuresTheCardAtListWidths() throws {
        try Self.cachePhoto()
        for width in [320, 340, 360, 375] {
            try Self.render(FeedView(viewModel: Self.feed(Self.posts)), name: "list-\(width)",
                            size: CGSize(width: CGFloat(width), height: Self.size.height), schemes: [.dark])
        }
    }

    /// Folded: the phone's Feed, for comparing with the pre-branch screen.
    @Test func rendersFoldedFeed() throws {
        try Self.cachePhoto()
        try Self.render(FeedView(viewModel: Self.feed(Self.posts)), name: "folded",
                        size: CGSize(width: 402, height: 874), width: .compact)
    }

    /// A post with three monitor screens, folded (user, 2026-12-13): the photo swipes between them with
    /// three dots, on the post and on the feed card; no small photos row under the post's photo.
    @Test func rendersPhotoPagerWithDots() throws {
        try Self.cachePhoto()
        let model = Self.detail(for: Self.posts[0])
        let path = model.segments[0].monitorPhotoPath ?? "monitor"
        model.segments[0].screenPhotoPaths = [path + "-2", path + "-3"]
        model.monitorURLs = [path: Self.monitorPhoto, path + "-2": Self.monitorPhoto, path + "-3": Self.monitorPhoto]
        #expect(model.pagerPhotos.count == 3)
        try Self.render(PostDetailView(viewModel: model), name: "post-pager",
                        size: CGSize(width: 402, height: 874), schemes: [.dark], width: .compact)

        let base = Self.posts[0]
        var segment = base.segments[0]
        let first = segment.monitorPhotoPath ?? "monitor"
        segment.screenPhotoPaths = [first + "-2", first + "-3"]
        let post = FeedPost(id: base.id, userId: base.userId, type: base.type, caption: base.caption,
                            workoutLabel: base.workoutLabel, totalDistanceM: base.totalDistanceM,
                            totalTimeMs: base.totalTimeMs, avgSplitMs: base.avgSplitMs, avgRate: base.avgRate,
                            photoVerified: true, loggedLate: false, isNewPB: false, postedAt: base.postedAt,
                            author: base.author, segments: [segment], sessionPhotos: [],
                            reactions: base.reactions, commentCounts: base.commentCounts)
        #expect(post.pages.count == 3)
        let feed = FeedViewModel()
        feed.seed(posts: [post], clubName: "Durham University Boat Club",
                  photoURLs: Dictionary(uniqueKeysWithValues: post.pages.map { ($0.path, Self.monitorPhoto) }))
        try Self.render(FeedView(viewModel: feed), name: "feed-pager",
                        size: CGSize(width: 402, height: 874), schemes: [.dark], width: .compact)
    }

    // MARK: - Rendering

    private static func render(_ content: some View, name: String, size: CGSize,
                               schemes: [ColorScheme] = [.dark, .light], width: LayoutWidth = .wide) throws {
        for scheme in schemes {
            let view = content
                .frame(width: size.width, height: size.height)
                .background(Tokens.Base.ground)
                .environment(\.colorScheme, scheme)
                .environment(\.layoutWidth, width)
                .environment(\.tabBarPlacement, width == .wide ? .rail : .bottom)
                .environment(FloatingBarVisibility())
            let host = UIHostingController(rootView: view)
            host.safeAreaRegions = []
            let scene = try #require(UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first)
            let window = UIWindow(windowScene: scene)
            window.frame = CGRect(origin: .zero, size: size)
            window.overrideUserInterfaceStyle = scheme == .dark ? .dark : .light
            window.rootViewController = host
            window.makeKeyAndVisible()
            for _ in 0..<20 { RunLoop.main.run(until: Date().addingTimeInterval(0.1)) }
            let image = UIGraphicsImageRenderer(size: size).image { _ in
                window.drawHierarchy(in: window.bounds, afterScreenUpdates: true)
            }
            let folder = ProcessInfo.processInfo.environment["RP_SNAPSHOT_DIR"].map { URL(fileURLWithPath: $0) }
                ?? FileManager.default.temporaryDirectory
            let url = folder.appendingPathComponent("feed-wide-\(name)-\(scheme == .dark ? "dark" : "light").png")
            try #require(image.pngData()).write(to: url)
            print("Feed snapshot: \(url.path)")
            window.isHidden = true
        }
    }
}
