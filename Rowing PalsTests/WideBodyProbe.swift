//
//  WideBodyProbe.swift
//  Rowing PalsTests
//

import SwiftUI

/// Wraps a built-in view (a modifier chain or an HStack, whose `.body` is fatal to call) in a custom
/// view, so the stack-depth test can evaluate a `body` that holds a screen's wide layout.
struct WideBodyProbe<Content: View>: View {
    let content: Content

    var body: some View {
        content
    }
}
