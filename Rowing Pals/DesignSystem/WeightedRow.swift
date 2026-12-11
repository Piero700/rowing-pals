//
//  WeightedRow.swift
//  Rowing Pals
//

import SwiftUI

/// Lays its children side by side with widths in proportion to `weights` (1.4 and 1 give the first
/// 1.4 times the width of the second), all as tall as the tallest, so cards in a row line up.
struct WeightedRow: Layout {
    let weights: [Double]
    let spacing: CGFloat

    private func widths(total: CGFloat, count: Int) -> [CGFloat] {
        let used = Array(weights.prefix(count))
        let sum = used.reduce(0, +)
        guard sum > 0 else { return [] }
        let free = max(0, total - spacing * CGFloat(max(0, count - 1)))
        return used.map { free * CGFloat($0 / sum) }
    }

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let total = proposal.width ?? 0
        let columns = widths(total: total, count: subviews.count)
        var height: CGFloat = 0
        for (subview, width) in zip(subviews, columns) {
            height = max(height, subview.sizeThatFits(ProposedViewSize(width: width, height: nil)).height)
        }
        return CGSize(width: total, height: height)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        let columns = widths(total: bounds.width, count: subviews.count)
        var x = bounds.minX
        for (subview, width) in zip(subviews, columns) {
            subview.place(at: CGPoint(x: x, y: bounds.minY), anchor: .topLeading,
                          proposal: ProposedViewSize(width: width, height: bounds.height))
            x += width + spacing
        }
    }
}
