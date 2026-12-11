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
            if let key = workspace.selected, let editor = workspace.editor(for: key), editor.isReady {
                crew(editor, key: key)
            } else if let key = workspace.selected, let editor = workspace.editor(for: key),
                      editor.hasLoaded, !editor.isLoading {
                // The boat couldn't load: say so, rather than offering an empty boat to edit.
                VStack(alignment: .leading, spacing: Tokens.Spacing.tight) {
                    Text(editor.errorMessage ?? "Couldn’t load the boat.")
                        .textStyle(Typography.meta)
                        .foregroundStyle(Tokens.System.error)
                        .fixedSize(horizontal: false, vertical: true)
                    Button("Try again") { Task { _ = await workspace.reload(key) } }
                        .buttonStyle(.rpGlassCompact)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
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

    /// A boat that leaves a list column's width spare beside it (anything shorter than an eight or a
    /// coxed quad) has its name, session and how-to in a column at the left, so the band is no taller
    /// than the boat; a longer boat has them in a row above it and the whole width to itself.
    @ViewBuilder
    private func crew(_ editor: CrewBoatViewModel, key: BoatKey) -> some View {
        let inner = max(width - 2 * Tokens.Spacing.loose, 0)
        let side = Tokens.Wide.boatsListWidth + Tokens.Wide.paneGap
        let drawn = SidewaysBoatDrawing.Layout(type: editor.type, style: .crewing,
                                               spacing: CrewRules.fittedSpacing(width: inner, type: editor.type)).width
        // Two ways only, and they can't flip-flop: `fittedSpacing` stops at `crewSeatSpacingMax`, so a
        // short boat stays narrower than the band and leaves room for the side column, while a long one
        // grows to fill the band and leaves none. Without that cap every boat would fill the width and
        // the side column would never show.
        if inner - drawn >= side {
            HStack(alignment: .top, spacing: Tokens.Wide.paneGap) {
                VStack(alignment: .leading, spacing: Tokens.Spacing.tight) {
                    title(editor)
                    WrapLayout(spacing: Tokens.Spacing.chip) { badges(editor) }
                    session(key)
                    Text(BoatBandDrawing.hint(isSculling: editor.type.isSculling))
                        .textStyle(Typography.statLabel)
                        .foregroundStyle(Tokens.Ink.secondary)
                        .fixedSize(horizontal: false, vertical: true)
                        .guidance()
                }
                .frame(width: Tokens.Wide.boatsListWidth, alignment: .leading)
                BoatBandDrawing(editor: editor, key: key, workspace: workspace, width: inner - side, showsHint: false)
            }
        } else {
            VStack(alignment: .leading, spacing: Tokens.Spacing.tight) {
                header(editor, key: key)
                BoatBandDrawing(editor: editor, key: key, workspace: workspace, width: inner)
            }
        }
    }

    private func title(_ editor: CrewBoatViewModel) -> some View {
        Text(editor.name.isEmpty ? "New boat" : editor.name)
            .textStyle(Typography.cardTitle)
            .foregroundStyle(Tokens.Ink.primary)
            .fixedSize(horizontal: false, vertical: true)
    }

    @ViewBuilder
    private func badges(_ editor: CrewBoatViewModel) -> some View {
        BrandChip(text: editor.type.label)
        if editor.isDirty {
            Text("Not saved")
                .textStyle(Typography.chip)
                .foregroundStyle(Tokens.Ink.secondary)
                .padding(.horizontal, Tokens.Spacing.chip)
                .background(Capsule().fill(Tokens.Surface.raised))
        }
    }

    /// The water session, opening it; or "Saved boat".
    @ViewBuilder
    private func session(_ key: BoatKey) -> some View {
        if let sessionId = key.sessionId, let session = viewModel.sessions.first(where: { $0.id == sessionId }) {
            Button {
                navigate(.waterSession(sessionId))
            } label: {
                HStack(spacing: Tokens.Spacing.caption) {
                    Text("\(viewModel.when(session)) · \(session.title)")
                        .tabularNumerals()
                        .multilineTextAlignment(.leading)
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

    /// "M1 eight  8+  ·  Today 07:00 · Morning outing ›".
    private func header(_ editor: CrewBoatViewModel, key: BoatKey) -> some View {
        HStack(alignment: .center, spacing: Tokens.Spacing.tight) {
            title(editor)
            badges(editor)
            Spacer(minLength: Tokens.Spacing.tight)
            session(key)
        }
    }
}
