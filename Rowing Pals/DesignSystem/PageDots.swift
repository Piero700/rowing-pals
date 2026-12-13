//
//  PageDots.swift
//  Rowing Pals
//

import SwiftUI

/// One dot per photo, the one showing lit, on a photo that swipes between photos (user, 2026-12-13:
/// "the dots correspond to the number of photos there are and which one you are on"). Nothing for a
/// single photo. Never takes a tap.
struct PageDots: View {
    let count: Int
    let current: Int

    var body: some View {
        if count > 1 {
            HStack(spacing: Tokens.PageDots.gap) {
                ForEach(0..<count, id: \.self) { index in
                    Circle()
                        .fill(index == current ? Tokens.PageDots.on : Tokens.PageDots.off)
                        .frame(width: Tokens.PageDots.dot, height: Tokens.PageDots.dot)
                }
            }
            .padding(.horizontal, Tokens.PageDots.horizontalPadding)
            .padding(.vertical, Tokens.PageDots.verticalPadding)
            .background { Capsule().fill(Tokens.PageDots.capsule) }
            .allowsHitTesting(false)
            .accessibilityElement()
            .accessibilityLabel("Photo \(current + 1) of \(count)")
        }
    }
}
