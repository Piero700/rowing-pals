//
//  UnseatedColumn.swift
//  Rowing Pals
//

import SwiftUI

/// The wide Boats screen's right column (decision 118): **Not seated**, the chosen boat's candidate
/// list moved beside it. Fastest predicted 2k first; each row has name, category, side, answer and 2k,
/// and can be dragged onto a seat or tapped to fill the chosen seat. Then those who can't make it,
/// faded and never seated.
struct UnseatedColumn: View {
    /// The tab bar along the bottom or on the right decides the room left below the last row.
    @Environment(\.tabBarPlacement) private var tabBarPlacement
    let workspace: BoatsWorkspace

    private static let shape = RoundedRectangle(cornerRadius: Tokens.Grouped.radius, style: .continuous)

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Tokens.Spacing.tight) {
                if let key = workspace.selected, let editor = workspace.editor(for: key), editor.isReady {
                    content(editor)
                }
                Color.clear.frame(height: tabBarPlacement.scrollBottom)
            }
        }
        .scrollIndicators(.hidden)
    }

    @ViewBuilder
    private func content(_ editor: CrewBoatViewModel) -> some View {
        let rows = editor.notSeated
        Text("Not seated · \(rows.count)")
            .textStyle(Typography.sectionTitle)
            .tabularNumerals()
            .foregroundStyle(Tokens.Ink.secondary)
            .accessibilityAddTraits(.isHeader)
        if let title = editor.pickerTitle {
            Text(title)
                .textStyle(Typography.statLabel)
                .foregroundStyle(Tokens.Ink.secondary)
                .fixedSize(horizontal: false, vertical: true)
        }
        if editor.seats[editor.selectedSeat ?? -1] != nil {
            card {
                GroupedButtonRow(title: "Empty this seat") { editor.emptySelectedSeat() }
                    .disabled(workspace.isSaving)
            }
        }
        if rows.isEmpty {
            Text("Nobody to offer yet: rowers appear here once they say they can make it.")
                .textStyle(Typography.meta)
                .foregroundStyle(Tokens.Ink.secondary)
                .fixedSize(horizontal: false, vertical: true)
        } else {
            card {
                ForEach(Array(rows.enumerated()), id: \.element.id) { index, row in
                    if index > 0 { divider }
                    NotSeatedRowView(row: row, isFaded: false) { editor.choose(row.member.id) }
                        .disabled(workspace.isSaving)
                        .draggable(CrewDragItem(source: .person(row.member.id)))
                }
            }
        }
        let cant = editor.cantMakeIt
        if !cant.isEmpty {
            Text("Can’t make it")
                .textStyle(Typography.sectionTitle)
                .foregroundStyle(Tokens.Ink.secondary)
                .accessibilityAddTraits(.isHeader)
                .padding(.top, Tokens.Spacing.tight)
            card {
                ForEach(Array(cant.enumerated()), id: \.element.id) { index, row in
                    if index > 0 { divider }
                    NotSeatedRowView(row: row, isFaded: true, onTap: nil)
                }
            }
        }
        if let note = editor.unansweredNote {
            Text(note)
                .textStyle(Typography.statLabel)
                .foregroundStyle(Tokens.Ink.secondary)
                .fixedSize(horizontal: false, vertical: true)
        }
    }

    private var divider: some View {
        Rectangle().fill(Tokens.Surface.line).frame(height: Tokens.Grouped.hairline)
    }

    private func card(@ViewBuilder _ content: () -> some View) -> some View {
        VStack(spacing: 0) { content() }
            .background(Self.shape.fill(Tokens.Surface.card))
            .clipShape(Self.shape)
            .overlay { Self.shape.strokeBorder(Tokens.Surface.cardEdge, lineWidth: Tokens.Grouped.hairline) }
    }
}
