//
//  ReviewTurnsSection.swift
//  Rowing Pals
//

import SwiftUI

/// "Rowed in turns" on Review session: several rowers took turns on one erg. The switch, who
/// rowed in order, and every piece with its rower (movable).
struct ReviewTurnsSection: View {
    let viewModel: ReviewSheetViewModel
    @State private var isChoosing = false

    var body: some View {
        @Bindable var model = viewModel
        VStack(alignment: .leading, spacing: Tokens.Grouped.groupGap) {
            GroupedSection(hint: "Took turns on one erg? Put everyone in the order you went and each person gets their own post with their pieces.") {
                GroupedToggleRow(label: "Rowed in turns", isOn: $model.rowsInTurns)
                if viewModel.rowsInTurns {
                    GroupedDivider()
                    GroupedRow(label: "Order") {
                        Text(viewModel.turnRowers.map { viewModel.turnName(for: $0) }.joined(separator: ", "))
                            .textStyle(Typography.detail)
                            .foregroundStyle(Tokens.Ink.secondary)
                            .lineLimit(1)
                            .truncationMode(.tail)
                    }
                    GroupedDivider()
                    GroupedButtonRow(title: "Choose who rowed") { isChoosing = true }
                }
            }
            if viewModel.rowsInTurns {
                if let problem = viewModel.turnsProblem { GroupedError(text: problem) }
                ReviewTurnPieces(viewModel: viewModel)
            }
        }
        .task(id: viewModel.rowsInTurns) { if viewModel.rowsInTurns { await viewModel.loadTurnPartners() } }
        .sheet(isPresented: $isChoosing) { TurnRowersSheet(viewModel: viewModel) }
    }
}

/// Every piece with the rower it goes to.
private struct ReviewTurnPieces: View {
    let viewModel: ReviewSheetViewModel

    var body: some View {
        let rowers = viewModel.turnRowers.map { (id: $0, name: viewModel.turnName(for: $0)) }
        let owners = viewModel.turnOwners
        GroupedSection(header: "Pieces") {
            ForEach(viewModel.turnPieces) { piece in
                if piece.id > 0 { GroupedDivider() }
                TurnPieceRow(
                    piece: piece,
                    ownerName: piece.id < owners.count ? viewModel.turnName(for: owners[piece.id]) : "—",
                    rowers: rowers
                ) { viewModel.moveTurnPiece(piece.id, to: $0) }
            }
        }
    }
}
