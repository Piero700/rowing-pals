//
//  TurnPieceRow.swift
//  Rowing Pals
//

import SwiftUI

/// One piece in the Rowed in turns list: its number, "distance · time", its split, and who rows
/// it. The name is a menu that hands the piece to someone else.
struct TurnPieceRow: View {
    let piece: TurnPiece
    let ownerName: String
    let rowers: [(id: UUID, name: String)]
    let onMove: (UUID) -> Void
    @AppStorage(PaceDisplay.storageKey) private var paceDisplay: PaceDisplay = .split

    var body: some View {
        HStack(spacing: Tokens.Spacing.tight) {
            Text("\(piece.id + 1)")
                .textStyle(Typography.statLabel)
                .tabularNumerals()
                .foregroundStyle(Tokens.Ink.faint)
                .frame(width: Tokens.Grouped.pieceNumberWidth, alignment: .leading)
            VStack(alignment: .leading, spacing: Tokens.Spacing.turnLineGap) {
                Text("\(piece.distanceM.formattedMetres) · \(piece.timeMs.formattedDurationMs)")
                    .textStyle(Typography.detail)
                    .tabularNumerals()
                    .foregroundStyle(Tokens.Ink.primary)
                    .lineLimit(1)
                Text(piece.splitMs > 0 ? piece.splitMs.formattedPace(display: paceDisplay) : "—")
                    .textStyle(Typography.statLabel)
                    .tabularNumerals()
                    .foregroundStyle(Tokens.Ink.secondary)
            }
            Spacer(minLength: Tokens.Spacing.tight)
            Menu {
                Section("Move to…") {
                    ForEach(rowers, id: \.id) { rower in
                        Button(rower.name) { onMove(rower.id) }
                    }
                }
            } label: {
                HStack(spacing: Tokens.Spacing.turnOwnerGap) {
                    Text(ownerName)
                        .textStyle(Typography.detail)
                        .foregroundStyle(Tokens.Accent.brand)
                        .lineLimit(1)
                    RPIconView(icon: .chevronUpDown, size: Tokens.Icon.small)
                        .foregroundStyle(Tokens.Ink.faint)
                }
                .frame(minHeight: Tokens.Size.minTap)
                .contentShape(Rectangle())
            }
            .accessibilityLabel("Piece \(piece.id + 1), rowed by \(ownerName). Move to…")
        }
        .padding(.horizontal, Tokens.Grouped.rowPadding)
        .frame(minHeight: Tokens.Grouped.rowHeight)
    }
}
