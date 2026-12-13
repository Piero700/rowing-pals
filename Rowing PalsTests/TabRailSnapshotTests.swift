//
//  TabRailSnapshotTests.swift
//  Rowing PalsTests
//

import SwiftUI
import Testing
import UIKit
@testable import Rowing_Pals

/// Draws the rower's shell (`RootView`) in the simulator's own window, so on the unfolded iPhone Duo
/// the tab rail stands in the real right-hand strip, and the rail alone with its pill hidden by a
/// scroll. Writes PNGs to `TEST_RUNNER_RP_SNAPSHOT_DIR` (or the temporary folder) for checking by eye.
@MainActor
struct TabRailSnapshotTests {
    @Test func rowerShellInTheWindow() throws {
        let image = try Self.render(RootView(), name: "rower-shell")
        #expect(image.size.width > 0)
    }

    @Test func railWithThePillHidden() throws {
        let visibility = FloatingBarVisibility()
        visibility.isExpanded = false
        let items: [FloatingTabBar<Int>.Item] = [
            .init(tab: 0, label: "Feed", icon: .home), .init(tab: 1, label: "Rankings", icon: .rankings),
            .init(tab: 2, label: "Calendar", icon: .calendar), .init(tab: 3, label: "Profile", icon: .profile)
        ]
        let rail = FloatingTabRail(items: items, selection: .constant(1), onReselect: { _ in }, showsLog: true,
                                   logLabel: "Log workout", onTapLog: {})
            .environment(visibility)
            .measuresTabBarPlacement()
        let image = try Self.render(rail, name: "rail-hidden")
        #expect(image.size.width > 0)
    }

    private static func render(_ content: some View, name: String) throws -> UIImage {
        let scene = try #require(UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first)
        let size = scene.coordinateSpace.bounds.size
        let view = content
            .measuresLayoutWidth()
            .background(Tokens.Base.ground)
            .environment(\.colorScheme, .dark)
        let host = UIHostingController(rootView: view)
        let window = UIWindow(windowScene: scene)
        window.frame = CGRect(origin: .zero, size: size)
        window.overrideUserInterfaceStyle = .dark
        window.rootViewController = host
        window.makeKeyAndVisible()
        for _ in 0..<30 { RunLoop.main.run(until: Date().addingTimeInterval(0.1)) }
        let image = UIGraphicsImageRenderer(size: size).image { _ in
            window.drawHierarchy(in: window.bounds, afterScreenUpdates: true)
        }
        let folder = ProcessInfo.processInfo.environment["RP_SNAPSHOT_DIR"].map { URL(fileURLWithPath: $0) }
            ?? FileManager.default.temporaryDirectory
        let url = folder.appendingPathComponent("r1-\(name).png")
        try #require(image.pngData()).write(to: url)
        print("Tab rail snapshot: \(url.path) \(Int(size.width))x\(Int(size.height)) trailing inset \(window.safeAreaInsets.right)")
        window.isHidden = true
        return image
    }
}
