//
//  TourOverlay.swift
//  Rowing Pals
//

import SwiftUI

/// The first-run tour (decision 109): the screen dimmed except round one tab bar control, and a
/// glass card above it (or, with the tab rail on the right, to its left) saying what that part of the app is for, with Skip and Next. Taps elsewhere
/// do nothing while it shows, so the tour can't be left half-way by accident.
struct TourOverlay: View {
    let steps: [TourStep]
    @Binding var index: Int
    let targets: [TourStep.Target: Anchor<CGRect>]
    /// Skip, or Done on the last card.
    let onFinish: () -> Void

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.tabBarPlacement) private var placement
    /// The card's height at its width beside the rail, so it can be kept on screen.
    @State private var cardHeight: CGFloat = 0

    var body: some View {
        GeometryReader { proxy in
            if steps.indices.contains(index) {
                let step = steps[index]
                let hole = targets[step.target].map { proxy[$0].insetBy(dx: -Tokens.Tour.cutoutInset, dy: -Tokens.Tour.cutoutInset) }
                ZStack {
                    TourScrim(hole: hole)
                    if placement == .rail, let hole {
                        besideRail(step: step, hole: hole, proxy: proxy)
                    } else {
                        aboveBar(step: step, hole: hole, proxy: proxy)
                    }
                }
                .animation(reduceMotion ? nil : .easeOut(duration: 0.25), value: index)
            }
        }
        .ignoresSafeArea()
    }

    private func card(_ step: TourStep) -> TourCard {
        TourCard(step: step, progress: TourRules.progressText(index: index, count: steps.count),
                 isLast: index == steps.count - 1, onSkip: onFinish, onNext: next)
    }

    /// The bottom bar: full width, just above the control; centred on screen if it can't be found.
    private func aboveBar(step: TourStep, hole: CGRect?, proxy: GeometryProxy) -> some View {
        VStack(spacing: 0) {
            Spacer(minLength: 0)
            card(step)
                .padding(.horizontal, Tokens.Spacing.screen)
            if let hole {
                Color.clear
                    .frame(height: max(0, proxy.size.height - hole.minY + Tokens.Tour.cardGap))
                    .allowsHitTesting(false)
            } else {
                Spacer(minLength: 0)
            }
        }
    }

    /// The rail on the right: to the rail's left, level with the control, inside the safe area.
    private func besideRail(step: TourStep, hole: CGRect, proxy: GeometryProxy) -> some View {
        let insets = proxy.safeAreaInsets
        let safe = CGRect(x: insets.leading, y: insets.top,
                          width: proxy.size.width - insets.leading - insets.trailing,
                          height: proxy.size.height - insets.top - insets.bottom)
        let frame = TourCardPlacement.besideRail(hole: hole, cardHeight: cardHeight, bounds: safe)
        return card(step)
            .frame(width: frame.width)
            .fixedSize(horizontal: false, vertical: true)
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { cardHeight = $0 }
            .position(x: frame.midX, y: frame.midY)
    }

    private func next() {
        if index < steps.count - 1 {
            index += 1
        } else {
            onFinish()
        }
    }
}
