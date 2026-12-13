//
//  View+RowerCalendarCard.swift
//  Rowing Pals
//

import SwiftUI

extension View {
    /// The rower Calendar's card ground (decision 115): a filled card with a hairline edge.
    func rowerCalendarCard() -> some View {
        let shape = RoundedRectangle(cornerRadius: Tokens.Radius.card, style: .continuous)
        return background(shape.fill(Tokens.Surface.card))
            .overlay { shape.strokeBorder(Tokens.Surface.cardEdge, lineWidth: Tokens.Grouped.hairline) }
    }
}
