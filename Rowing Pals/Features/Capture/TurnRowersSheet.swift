//
//  TurnRowersSheet.swift
//  Rowing Pals
//

import SwiftUI

/// Choosing who took turns on the erg, then dragging them into the order they went. The poster
/// is the first row, "You", and always stays in.
struct TurnRowersSheet: View {
    let viewModel: ReviewSheetViewModel
    @Environment(\.dismiss) private var dismiss
    /// Always editing, so the order can be dragged and anyone but you taken out.
    @State private var editMode: EditMode = .active

    /// Who's in the list, whatever the order. The list is rebuilt when it changes: rows added to a
    /// list already in edit mode got no delete button and their drags were undone (user,
    /// 2026-12-11: a rower just added couldn't be removed or moved until the sheet was reopened).
    private var rowersKey: String {
        viewModel.turnRowers.map(\.uuidString).sorted().joined(separator: ",")
    }

    private var others: [TurnPartner] {
        viewModel.turnPartners.filter { !viewModel.turnRowers.contains($0.id) }
    }

    var body: some View {
        NavigationStack {
            List {
                Section {
                    ForEach(viewModel.turnRowers, id: \.self) { id in
                        TurnRowerRow(number: (viewModel.turnRowers.firstIndex(of: id) ?? 0) + 1,
                                     name: viewModel.turnName(for: id))
                            .listRowBackground(Tokens.Surface.card)
                            .deleteDisabled(id == viewModel.posterId)
                    }
                    .onMove { source, destination in
                        var order = viewModel.turnRowers
                        order.move(fromOffsets: source, toOffset: destination)
                        viewModel.setTurnRowers(order)
                    }
                    .onDelete { offsets in
                        viewModel.setTurnRowers(viewModel.turnRowers.enumerated()
                            .filter { !offsets.contains($0.offset) }.map(\.element))
                    }
                } header: {
                    Text("In the order you rowed")
                } footer: {
                    Text("Drag to change the order. Each piece goes to the next person in this list.")
                        .guidance()
                }
                if !others.isEmpty {
                    Section("Add a rower") {
                        ForEach(others) { partner in
                            Button {
                                viewModel.setTurnRowers(viewModel.turnRowers + [partner.id])
                            } label: {
                                HStack {
                                    Text(partner.displayName)
                                        .textStyle(Typography.detail)
                                        .foregroundStyle(Tokens.Ink.primary)
                                    Spacer(minLength: 0)
                                    RPIconView(icon: .plusCircle, size: Tokens.Icon.detail)
                                        .foregroundStyle(Tokens.Accent.brand)
                                }
                                .frame(minHeight: Tokens.Grouped.rowHeight)
                                .contentShape(Rectangle())
                            }
                            .listRowBackground(Tokens.Surface.card)
                        }
                    }
                }
            }
            .id(rowersKey)
            .environment(\.editMode, $editMode)
            .scrollContentBackground(.hidden)
            .background(Tokens.Base.ground)
            .navigationTitle("Who rowed")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") { dismiss() }
                }
            }
            .task { await viewModel.loadTurnPartners() }
        }
        // A sheet gets no back-swipe from a navigation stack, so this lets it be swiped away from
        // the left edge (decision 61).
        .edgeSwipeToDismiss()
        .tint(Tokens.Accent.brand)
    }
}

/// One rower in the order list: their place, then their name.
private struct TurnRowerRow: View {
    let number: Int
    let name: String

    var body: some View {
        HStack(spacing: Tokens.Spacing.loose) {
            Text("\(number)")
                .textStyle(Typography.statLabel)
                .tabularNumerals()
                .foregroundStyle(Tokens.Ink.faint)
                .frame(width: Tokens.Grouped.pieceNumberWidth, alignment: .trailing)
            Text(name)
                .textStyle(Typography.detail)
                .foregroundStyle(Tokens.Ink.primary)
        }
        .frame(minHeight: Tokens.Grouped.rowHeight)
        .accessibilityElement(children: .combine)
    }
}
