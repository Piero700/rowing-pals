//
//  CrewBoatView.swift
//  Rowing Pals
//

import SwiftUI
import UniformTypeIdentifiers

/// Crew a boat (CoachBoatEdit; decisions 67, 70, 87, 88): Boat name, Boat type (1x 2x 2− 4− 4+ 4x 4x+
/// 8+), Rigging (stroke-rigged, bow-rigged or custom with ⇄ on each oar; none for sculls), Colour (none,
/// a swatch or any colour), then the crew: the boat on its side as the rower's Feed draws it, stern on
/// the left, scrolling when it's longer than the card, with a button under each seat — the rower's
/// name, "Usually stroke side" when they're on their other side, or the empty seat dashed. Tap a seat
/// (or its button), then a rower; hold and drag a name onto another seat to swap.
/// In a session: Keep in Saved boats, Save boat, Delete boat. For a saved boat: Save, Delete.
struct CrewBoatView: View {
    @State private var viewModel: CrewBoatViewModel
    @State private var isConfirmingDelete = false
    /// Back with this boat's shared draft changed: "Save changes?".
    @State private var isAskingToSave = false
    @Environment(\.dismiss) private var dismiss

    private static let cardShape = RoundedRectangle(cornerRadius: Tokens.Radius.card, style: .continuous)

    /// Set when the page edits the Boats workspace's draft of this boat (decision 118): Save then
    /// stores every changed boat, Delete goes through the workspace, its save errors show here, and
    /// Back asks "Save changes?" while the boat has unsaved changes.
    private let workspace: BoatsWorkspace?
    /// The boat the shared draft is, in the workspace.
    private let key: BoatKey?

    init(mode: CrewBoatViewModel.Mode) {
        _viewModel = State(initialValue: CrewBoatViewModel(mode: mode))
        workspace = nil
        key = nil
    }

    /// Edits the workspace's draft, the same one the unfolded screen shows.
    init(editor: CrewBoatViewModel, workspace: BoatsWorkspace, key: BoatKey) {
        _viewModel = State(initialValue: editor)
        self.workspace = workspace
        self.key = key
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                if viewModel.hasLoaded {
                    form
                } else {
                    ProgressView()
                        .frame(maxWidth: .infinity)
                        .padding(.top, 40)
                }
            }
            .padding(.horizontal, Tokens.Spacing.screen)
            .padding(.top, 4)
            .padding(.bottom, 40)
        }
        .scrollIndicators(.hidden)
        .safeAreaInset(edge: .top, spacing: 0) {
            ScreenHeader(title: viewModel.isSessionBoat ? "Boat" : "Saved boat") { goBack() }
                .saveChangesAlert(isPresented: $isAskingToSave, changedBoats: workspace?.dirtyKeys.count ?? 1,
                                  onSave: { Task { if await saveBoat() { dismiss() } } },
                                  onDiscard: { Task { if await discardDraft() { dismiss() } } },
                                  onCancel: {})
        }
        .background(Tokens.Base.ground)
        .toolbar(.hidden, for: .navigationBar)
        .dismissesKeyboardOnTap()
        // A workspace draft is loaded already (or loading): loading again would drop its changes.
        .task { if !viewModel.isReady && !viewModel.isLoading { await viewModel.load() } }
        .alert("Delete \(viewModel.name.isEmpty ? "this boat" : viewModel.name)?", isPresented: $isConfirmingDelete) {
            Button("Delete", role: .destructive) {
                Task { if await deleteBoat() { dismiss() } }
            }
            Button("Cancel", role: .cancel) {}
        } message: {
            Text(viewModel.isSessionBoat
                 ? "It comes out of this session, and off the Feed of everyone in it."
                 : "It comes out of Saved boats. Sessions it was added to keep their boats.")
        }
    }

    @ViewBuilder
    private var form: some View {
        if let workspace, BoatsSaveErrors.isShown(for: workspace) {
            BoatsSaveErrors(workspace: workspace)
                .padding(.top, Tokens.Spacing.tight)
        }
        GroupedSection {
            GroupedTextRow(label: "Boat name", placeholder: "M1 four", text: $viewModel.name)
        }
        .padding(.top, Tokens.Spacing.tight)

        FormLabel("Boat type").padding(.top, Tokens.Spacing.card)
        // One row that scrolls sideways (user, 2026-10-18), so the eight types never stack.
        ScrollView(.horizontal) {
            HStack(spacing: 6) {
                ForEach(BoatType.allCases, id: \.self) { type in
                    Button(type.label) { viewModel.type = type }
                        .buttonStyle(.rpPill(isOn: viewModel.type == type))
                        .monospacedDigit()
                }
            }
        }
        .scrollIndicators(.hidden)
        .scrollClipDisabled()

        if !viewModel.type.isSculling {
            FormLabel("Rigging").padding(.top, Tokens.Spacing.card)
            PillSegmentedControl(options: Rigging.allCases.map(\.label), selection: Binding(
                get: { Rigging.allCases.firstIndex(of: viewModel.rigging) ?? 0 },
                set: { viewModel.rigging = Rigging.allCases[$0] }
            ))
            FormFootnote(viewModel.rigging == .custom
                ? "Custom: tap ⇄ beside an oar to put it on the other side — for a bucket rig or any staggered setup."
                : "Stroke-rigged: the stroke’s oar is on stroke side, then the seats alternate. Bow-rigged is the other way round.")
                .guidance()
        }

        FormLabel("Colour").padding(.top, Tokens.Spacing.card)
        colourRow
        FormFootnote("Colour a boat to pick it out at a glance. Its crew see it on their Feed too.")
            .guidance()

        FormSectionTitle("Crew")
        crewCard
        FormFootnote("Tap a seat, then a rower, or drag a rower onto a seat. Hold and drag a seat to swap. Rowers set their side in their profile.")
            .guidance()

        picker

        if viewModel.isSessionBoat {
            GroupedSection {
                GroupedToggleRow(label: "Keep in Saved boats", hint: "Add this crew to later sessions in a tap.", isOn: $viewModel.keepSaved)
            }
            .padding(.top, Tokens.Spacing.group)
        }

        // A workspace save's errors show at the top already.
        if let error = viewModel.errorMessage, workspace?.lastErrors.values.contains(error) != true {
            Text(error)
                .textStyle(Typography.meta)
                .foregroundStyle(Tokens.System.error)
                .padding(.horizontal, 4)
                .padding(.top, Tokens.Spacing.loose)
        }

        Button {
            Task { if await saveBoat() { dismiss() } }
        } label: {
            if viewModel.isSaving || workspace?.isSaving == true {
                ProgressView().tint(Tokens.Ink.onBrand)
            } else {
                Text("Save boat")
            }
        }
        .buttonStyle(.rpPrimary)
        .disabled(viewModel.isSaving || workspace?.isSaving == true || viewModel.problem != nil)
        .padding(.top, Tokens.Spacing.card)

        if !viewModel.isNew {
            Button("Delete boat") { isConfirmingDelete = true }
                .buttonStyle(.rpDestructive)
                .disabled(viewModel.isSaving || workspace?.isSaving == true)
                .padding(.top, Tokens.Spacing.tight)
        }
    }

    /// Saves this boat, or with a workspace draft every changed boat together (one Save, decision 118).
    private func saveBoat() async -> Bool {
        guard let workspace else { return await viewModel.save() }
        return await workspace.saveAll().succeeded
    }

    private func deleteBoat() async -> Bool {
        guard let workspace, let key else { return await viewModel.delete() }
        return await workspace.delete(key)
    }

    /// Back: a page with its own editor goes, as it always did. A shared draft with changes asks
    /// "Save changes?" first, so nothing the coach thinks was dropped is kept and saved later.
    private func goBack() {
        guard let workspace, let key else { return dismiss() }
        switch workspace.leave(key) {
        case .switched: dismiss()
        case .needsConfirm: isAskingToSave = true
        case .busy: break
        }
    }

    /// "Save changes?" → Discard: drops this boat's draft (and its session's), as Back used to.
    private func discardDraft() async -> Bool {
        guard let workspace, let key else { return true }
        return await workspace.discardDraft(key).succeeded
    }

    // MARK: - Colour

    /// None, the swatches, then Apple's colour picker for any other colour (decision 87).
    private var colourRow: some View {
        ScrollView(.horizontal) {
            HStack(spacing: Tokens.Spacing.tight) {
                BoatColourChoices(viewModel: viewModel)
            }
        }
        .scrollIndicators(.hidden)
        .scrollClipDisabled()
    }

    // MARK: - The crew drawing

    /// The boat on its side (decision 88): a tap target on every seat, a name button under it, and ⇄
    /// beside each oar for custom rigging. Longer boats scroll, as on the rower's Feed.
    private var crewCard: some View {
        let empty = Set(BoatRules.seats(viewModel.type).filter { viewModel.seats[$0] == nil })
        let isSweep = !viewModel.type.isSculling
        return VStack(alignment: .leading, spacing: Tokens.Spacing.tight) {
            SidewaysBoatStrip(setup: viewModel.setup, names: [:], colour: viewModel.colour, style: .crewing,
                              selectedSeat: viewModel.selectedSeat, emptySeats: empty,
                              times: viewModel.seatTimes) { layout in
                    let times = viewModel.seatTimes
                ForEach(BoatRules.seatsSternToBow(viewModel.type), id: \.self) { seat in
                    let x = layout.xs[seat] ?? 0
                    Button {
                        viewModel.selectedSeat = seat
                    } label: {
                        Color.clear
                            .frame(width: Tokens.Boat.seatTapTarget, height: Tokens.Boat.seatTapTarget)
                            .contentShape(Circle())
                    }
                    .buttonStyle(IconPressStyle())
                    .accessibilityHidden(true)
                    .position(x: x, y: Tokens.Boat.sidewaysHullCentre)
                    // Hung from the top, so a two-line note grows down, away from the blades.
                    let room = layout.height - Tokens.Boat.crewButtonTop
                    CrewSeatButton(viewModel: viewModel, seat: seat, time: times[seat]) { item in
                        viewModel.drop(item, onSeat: seat)
                    }
                        .frame(width: Tokens.Boat.crewSeatSpacing - Tokens.Boat.crewButtonInset, height: room, alignment: .top)
                        .position(x: x, y: Tokens.Boat.crewButtonTop + room / 2)
                }
                if viewModel.rigging == .custom && isSweep {
                    ForEach(1...viewModel.type.rowers, id: \.self) { seat in
                        let up = viewModel.side(of: seat) == .stroke
                        let pin = Tokens.Boat.sidewaysHullCentre
                            + (up ? -1 : 1) * (Tokens.Boat.sidewaysHullHalfWidth + Tokens.Boat.sidewaysRiggerReach)
                        CrewFlipButton(viewModel: viewModel, seat: seat)
                            .position(x: (layout.xs[seat] ?? 0) - Tokens.Boat.flipButtonOffset, y: pin)
                    }
                }
            }
            if isSweep {
                Text("Stroke side’s oars are above the boat, bow side’s below.")
                    .textStyle(Typography.statLabel)
                    .foregroundStyle(Tokens.Ink.secondary)
                    .guidance()
            }
        }
        .padding(.horizontal, Tokens.Spacing.loose)
        .padding(.vertical, Tokens.Spacing.loose)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Self.cardShape.fill(Tokens.Surface.card))
        .overlay { Self.cardShape.strokeBorder(Tokens.Surface.cardEdge, lineWidth: Tokens.Grouped.hairline) }
    }

    // MARK: - Choosing a rower

    @ViewBuilder
    private var picker: some View {
        if let title = viewModel.pickerTitle {
            HStack(alignment: .firstTextBaseline) {
                FormSectionTitle(title)
                Spacer(minLength: 0)
                if let caption = viewModel.availabilityCaption {
                    Text(caption)
                        .textStyle(Typography.statLabel)
                        .tabularNumerals()
                        .foregroundStyle(Tokens.Ink.secondary)
                        .padding(.top, Tokens.Spacing.group)
                }
            }
            let candidates = viewModel.candidates
            VStack(spacing: 0) {
                if viewModel.seats[viewModel.selectedSeat ?? -1] != nil {
                    Button {
                        viewModel.emptySelectedSeat()
                    } label: {
                        Text("Empty this seat")
                            .textStyle(Typography.rowTitle)
                            .foregroundStyle(Tokens.Accent.brand)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .padding(.horizontal, Tokens.Spacing.card)
                            .frame(minHeight: Tokens.Size.rowCompact)
                            .contentShape(Rectangle())
                    }
                    .buttonStyle(IconPressStyle())
                    if !candidates.isEmpty { Rectangle().fill(Tokens.Surface.line).frame(height: Tokens.Grouped.hairline) }
                }
                if candidates.isEmpty {
                    Text("Nobody to offer yet: rowers appear here once they say they can make it.")
                        .textStyle(Typography.meta)
                        .foregroundStyle(Tokens.Ink.secondary)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(Tokens.Spacing.card)
                }
                ForEach(Array(candidates.enumerated()), id: \.element.id) { index, candidate in
                    if index > 0 { Rectangle().fill(Tokens.Surface.line).frame(height: Tokens.Grouped.hairline) }
                    candidateRow(candidate)
                }
            }
            .background(Self.cardShape.fill(Tokens.Surface.card))
            .clipShape(Self.cardShape)
            .overlay { Self.cardShape.strokeBorder(Tokens.Surface.cardEdge, lineWidth: Tokens.Grouped.hairline) }
            if let note = viewModel.unansweredNote {
                FormFootnote(note)
            }
        }
    }

    @ViewBuilder
    private func candidateRow(_ candidate: CrewBoatViewModel.Candidate) -> some View {
        if candidate.blockedReason == nil && viewModel.canDrop(candidate.member.id) {
            candidateButton(candidate).draggable(CrewDragItem(source: .person(candidate.member.id)))
        } else {
            candidateButton(candidate)
        }
    }

    private func candidateButton(_ candidate: CrewBoatViewModel.Candidate) -> some View {
        Button {
            viewModel.choose(candidate.member.id)
        } label: {
            HStack(spacing: Tokens.Spacing.loose) {
                AvatarPlaceholder(diameter: Tokens.Size.rowIcon, name: candidate.member.displayName, userId: candidate.member.id)
                VStack(alignment: .leading, spacing: 2) {
                    Text(candidate.member.displayName)
                        .textStyle(Typography.rowTitle)
                        .foregroundStyle(Tokens.Ink.primary)
                        .lineLimit(1)
                    Text(candidate.blockedReason ?? candidate.detail)
                        .textStyle(Typography.meta)
                        .tabularNumerals()
                        .foregroundStyle(Tokens.Ink.secondary)
                        .lineLimit(1)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                if let current = candidate.currentSeat {
                    Text(BoatRules.seatTitle(current, type: viewModel.type))
                        .textStyle(Typography.chip)
                        .foregroundStyle(Tokens.Ink.primary)
                        .padding(.horizontal, 9)
                        .padding(.vertical, 2)
                        .background(Capsule().fill(Tokens.Surface.raised))
                } else if candidate.fits && candidate.blockedReason == nil {
                    BrandChip(text: "Fits")
                } else if candidate.isCox {
                    // A cox offered for a rowing seat (decision 78).
                    Text(RowingSide.cox.label)
                        .textStyle(Typography.chip)
                        .foregroundStyle(Tokens.Ink.primary)
                        .padding(.horizontal, 9)
                        .padding(.vertical, 2)
                        .background(Capsule().fill(Tokens.Surface.raised))
                }
            }
            .padding(.horizontal, Tokens.Spacing.card)
            .padding(.vertical, Tokens.Spacing.tight)
            .frame(minHeight: Tokens.Size.row)
            .contentShape(Rectangle())
        }
        .buttonStyle(IconPressStyle())
        .disabled(candidate.blockedReason != nil)
        .opacity(candidate.blockedReason == nil ? 1 : 0.55)
    }
}
