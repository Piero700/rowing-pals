//
//  ProfileWideRules.swift
//  Rowing Pals
//

import CoreGraphics

/// The sums behind the wide Profile's recent-posts strip (decision 118): square tiles across the
/// column, as many whole rows as fit in the height left under the bests.
enum ProfileWideRules {
    /// A square tile's side when `columns` of them share `width` with `spacing` between.
    static func tileSide(width: CGFloat, columns: Int, spacing: CGFloat) -> CGFloat {
        guard columns > 0 else { return 0 }
        return max((width - spacing * CGFloat(columns - 1)) / CGFloat(columns), 0)
    }

    /// Whole rows of `side` tiles that fit in `height`; never fewer than one.
    static func rows(height: CGFloat, side: CGFloat, spacing: CGFloat) -> Int {
        guard side > 0, height > 0 else { return 1 }
        // The small allowance keeps a row that fits exactly from being lost to rounding.
        return max(Int(((height + spacing) / (side + spacing) + 0.0001).rounded(.down)), 1)
    }

    /// How the bests fill their rows: across `Tokens.Wide.profileBestsColumns` or one more, whichever
    /// leaves fewer empty slots (a tie goes to the fewer), and the last row's tiles share the whole
    /// row. The counts per row, top to bottom: 9 bests are 5 then 4.
    static func bestsRows(count: Int,
                          columns: Int = Tokens.Wide.profileBestsColumns,
                          moreColumns: Int = Tokens.Wide.profileBestsMaxColumns) -> [Int] {
        guard count > 0, columns > 0 else { return [] }
        func gaps(_ across: Int) -> Int { (across - count % across) % across }
        let across = gaps(moreColumns) < gaps(columns) ? moreColumns : columns
        var rows = Array(repeating: across, count: count / across)
        if count % across > 0 { rows.append(count % across) }
        return rows
    }

    /// How many recent posts fill the space.
    static func recentPostCount(height: CGFloat, width: CGFloat, columns: Int, spacing: CGFloat) -> Int {
        let side = tileSide(width: width, columns: columns, spacing: spacing)
        return rows(height: height, side: side, spacing: spacing) * columns
    }
}
