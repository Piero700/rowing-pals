//
//  BoatBand.swift
//  Rowing Pals
//

import SwiftUI

/// The top of the wide Boats screen (decision 118): the chosen boat's name at the left, its session
/// beside it, and the boat on its side across the whole width. The seats spread to fill it
/// (`CrewRules.fittedSpacing`), so an eight fits without scrolling and a smaller boat grows to the cap
/// and sits centred; the seat buttons and their writing grow with the spacing. Tap a seat to choose
/// it, drag a rower onto a seat, or drag one seat onto another to swap.
struct BoatBand: View {
    let viewModel: CoachBoatsViewModel
    let workspace: BoatsWorkspace

    @State private var width: CGFloat = 0
    @Environment(\.navigate) private var navigate

    private static let cardShape = RoundedRectangle(cornerRadius: Tokens.Radius.card, style: .continuous)

    var body: some View {
        Group {
            if let key = workspace.selected, let editor = workspace.editor(for: key), editor.hasLoaded {
                VStack(alignment: .leading, spacing: Tokens.Spacing.tight) {
                    header(editor, key: key)
                    BoatBandDrawing(editor: editor, key: key, workspace: workspace,
                                    width: max(width - 2 * Tokens.Spacing.loose, 0))
                }
            } else if workspace.selected == nil && viewModel.hasLoaded {
                GuidedText("No boats yet.", hint: "Tap + and choose Water session to plan one and crew its boats, or add a saved boat.")
                    .textStyle(Typography.meta)
                    .foregroundStyle(Tokens.Ink.secondary)
                    .frame(maxWidth: .infinity, alignment: .leading)
            } else {
                ProgressView()
                    .frame(maxWidth: .infinity, minHeight: Tokens.Boat.crewHeight)
            }
        }
        .padding(Tokens.Spacing.loose)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Self.cardShape.fill(Tokens.Surface.card))
        .overlay { Self.cardShape.strokeBorder(Tokens.Surface.cardEdge, lineWidth: Tokens.Grouped.hairline) }
        .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { width = $0 }
    }

    /// "M1 eight  8+  ·  Today 07:00 · Morning outing ›".
    private func header(_ editor: CrewBoatViewModel, key: BoatKey) -> some View {
        HStack(alignment: .center, spacing: Tokens.Spacing.tight) {
            Text(editor.name.isEmpty ? "New boat" : editor.name)
                .textStyle(Typography.cardTitle)
                .foregroundStyle(Tokens.Ink.primary)
                .fixedSize(horizontal: false, vertical: true)
            BrandChip(text: editor.type.label)
            if editor.isDirty {
                Text("Not saved")
                    .textStyle(Typography.chip)
                    .foregroundStyle(Tokens.Ink.secondary)
                    .padding(.horizontal, Tokens.Spacing.chip)
                    .background(Capsule().fill(Tokens.Surface.raised))
            }
            Spacer(minLength: Tokens.Spacing.tight)
            if let sessionId = key.sessionId, let session = viewModel.sessions.first(where: { $0.id == sessionId }) {
                Button {
                    navigate(.waterSession(sessionId))
                } label: {
                    HStack(spacing: Tokens.Spacing.caption) {
                        Text("\(viewModel.when(session)) · \(session.title)")
                            .tabularNumerals()
                            .multilineTextAlignment(.trailing)
                        RPIconView(icon: .chevronRight, size: Tokens.Icon.small)
                    }
                    .textStyle(Typography.meta)
                    .foregroundStyle(Tokens.Accent.brand)
                    .frame(minHeight: Tokens.Size.minTap)
                    .contentShape(Rectangle())
                }
                .buttonStyle(IconPressStyle())
                .accessibilityLabel("Open the water session")
            } else {
                Text("Saved boat")
                    .textStyle(Typography.meta)
                    .foregroundStyle(Tokens.Ink.secondary)
            }
        }
    }
}
