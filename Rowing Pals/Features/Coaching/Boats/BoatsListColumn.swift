//
//  BoatsListColumn.swift
//  Rowing Pals
//

import SwiftUI

/// The wide Boats screen's left column (decision 118): today's and upcoming water sessions with their
/// boats, then Saved boats, then + New. Each boat says how it stands ("Full · avg 2k 6:40", "2 seats
/// empty"); tapping one shows it, asking "Save changes?" first when anything is unsaved.
struct BoatsListColumn: View {
    /// The tab bar along the bottom or on the right decides the room left below the last row.
    @Environment(\.tabBarPlacement) private var tabBarPlacement
    let viewModel: CoachBoatsViewModel
    let workspace: BoatsWorkspace
    let onChoose: (BoatKey) -> Void

    @Environment(\.navigate) private var navigate

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Tokens.Spacing.tight) {
                newMenu
                if let error = viewModel.errorMessage {
                    Text(error)
                        .textStyle(Typography.meta)
                        .foregroundStyle(Tokens.System.error)
                        .fixedSize(horizontal: false, vertical: true)
                }
                if viewModel.hasLoaded && viewModel.sessions.isEmpty {
                    GuidedText("No water sessions coming up.", hint: "Tap + and choose Water session to plan one and crew its boats.")
                        .textStyle(Typography.meta)
                        .foregroundStyle(Tokens.Ink.secondary)
                }
                ForEach(viewModel.today + viewModel.upcoming) { session in
                    sessionGroup(session)
                }
                sectionTitle("Saved boats")
                if viewModel.hasLoaded && viewModel.savedBoats.isEmpty {
                    GuidedText("No saved boats yet.", hint: "Save one with + New, or turn on Keep in Saved boats when you crew a boat.")
                        .textStyle(Typography.meta)
                        .foregroundStyle(Tokens.Ink.secondary)
                }
                ForEach(viewModel.savedBoats) { boat in
                    let key = BoatKey.saved(boat.id)
                    tile(key) {
                        BoatListTile(name: boat.name, type: boat.setup.type,
                                     status: boat.uses == 1 ? "Used once" : "Used \(boat.uses) times",
                                     isSent: nil, isDirty: workspace.editor(for: key)?.isDirty == true,
                                     isSelected: workspace.selected == key)
                    }
                }
                Color.clear.frame(height: tabBarPlacement.scrollBottom)
            }
        }
        .scrollIndicators(.hidden)
    }

    /// + New: a water session (its boats are added there) or a saved boat.
    private var newMenu: some View {
        Menu {
            Button("Water session") { navigate(.newWaterSession(WaterSessionSeed(day: Date()))) }
            Button("Saved boat") { navigate(.savedBoat(nil)) }
        } label: {
            Label("New", icon: .plus)
        }
        .buttonStyle(.rpGlassCompact)
    }

    private func sessionGroup(_ session: WaterSession) -> some View {
        VStack(alignment: .leading, spacing: Tokens.Spacing.tight) {
            Button {
                navigate(.waterSession(session.id))
            } label: {
                HStack(alignment: .firstTextBaseline, spacing: Tokens.Spacing.caption) {
                    VStack(alignment: .leading, spacing: Tokens.Spacing.line) {
                        Text(viewModel.when(session))
                            .textStyle(Typography.statLabel)
                            .fontWeight(.semibold)
                            .tabularNumerals()
                            .foregroundStyle(Tokens.Accent.brand)
                        Text(session.title)
                            .textStyle(Typography.meta)
                            .foregroundStyle(Tokens.Ink.secondary)
                            .multilineTextAlignment(.leading)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    Spacer(minLength: 0)
                    RPIconView(icon: .chevronRight, size: Tokens.Icon.small)
                        .foregroundStyle(Tokens.Ink.faint)
                }
                .padding(.top, Tokens.Spacing.tight)
                .contentShape(Rectangle())
            }
            .buttonStyle(IconPressStyle())
            .accessibilityHint("Opens the water session")
            let boats = (viewModel.boats[session.id] ?? []).sorted { $0.position < $1.position }
            if boats.isEmpty {
                Text("No boats yet. Open the session to add them.")
                    .textStyle(Typography.statLabel)
                    .foregroundStyle(Tokens.Ink.secondary)
                    .fixedSize(horizontal: false, vertical: true)
            }
            ForEach(boats) { boat in
                let key = BoatKey.session(session: session.id, boat: boat.id)
                tile(key) {
                    BoatListTile(name: boat.name, type: boat.boatType, status: viewModel.tileStatus(boat),
                                 isSent: boat.isSent, isDirty: workspace.editor(for: key)?.isDirty == true,
                                 isSelected: workspace.selected == key)
                }
            }
        }
    }

    private func tile(_ key: BoatKey, @ViewBuilder label: () -> BoatListTile) -> some View {
        Button {
            onChoose(key)
        } label: {
            label()
        }
        .buttonStyle(IconPressStyle())
        .disabled(workspace.isSaving)
    }

    private func sectionTitle(_ title: String) -> some View {
        Text(title)
            .textStyle(Typography.sectionTitle)
            .foregroundStyle(Tokens.Ink.secondary)
            .accessibilityAddTraits(.isHeader)
            .padding(.top, Tokens.Spacing.tight)
    }
}
