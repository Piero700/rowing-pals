//
//  CheckSplitsView.swift
//  Rowing Pals
//

import SwiftUI

/// Check your splits (decision 112): a post someone else made for you, rowing in turns on one erg,
/// opened to correct its numbers. One grouped card per rep: its time and metres to type, the split
/// worked out from them, and a red Remove rep. Save, top right, puts the reps on your post, your
/// totals and the leaderboards; the post page reloads.
struct CheckSplitsView: View {
    @State private var viewModel: CheckSplitsViewModel
    @FocusState private var focus: Field?
    @Environment(\.dismiss) private var dismiss

    /// Which rep's time or metres has the keyboard.
    enum Field: Hashable {
        case time(UUID)
        case metres(UUID)
    }

    init(sessionId: UUID) {
        _viewModel = State(initialValue: CheckSplitsViewModel(sessionId: sessionId))
    }

    /// For a preview or snapshot: the screen with its reps already loaded.
    init(viewModel: CheckSplitsViewModel) {
        _viewModel = State(initialValue: viewModel)
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                if viewModel.hasLoaded {
                    CheckSplitsForm(viewModel: viewModel, focus: $focus)
                } else if let error = viewModel.errorMessage {
                    GroupedError(text: error)
                } else {
                    ProgressView()
                        .frame(maxWidth: .infinity)
                        .padding(.top, Tokens.Spacing.group)
                }
            }
            .padding(.horizontal, Tokens.Spacing.screen)
            .padding(.bottom, Tokens.Spacing.group)
        }
        .scrollIndicators(.hidden)
        .safeAreaInset(edge: .top, spacing: 0) {
            ScreenHeader(title: "Check your splits", onBack: { dismiss() }) {
                HeaderSaveButton(title: "Save", isSaving: viewModel.isSaving,
                                 isDisabled: !viewModel.hasLoaded || viewModel.saveBlocker != nil || !viewModel.hasChanges) {
                    focus = nil
                    Task { if await viewModel.save() { dismiss() } }
                }
            }
        }
        .background(Tokens.Base.ground)
        .toolbar(.hidden, for: .navigationBar)
        .dismissesKeyboardOnTap()
        .edgeSwipeToDismiss()
        .task { await viewModel.load() }
    }
}

/// Every rep's card, then the totals as edited and anything stopping Save.
private struct CheckSplitsForm: View {
    let viewModel: CheckSplitsViewModel
    let focus: FocusState<CheckSplitsView.Field?>.Binding

    var body: some View {
        VStack(alignment: .leading, spacing: Tokens.Grouped.groupGap) {
            GroupedNote(text: "Fix any rep the monitor or the order got wrong, or remove one you didn’t row.")
                .guidance()
            ForEach(Array(viewModel.reps.enumerated()), id: \.element.id) { index, rep in
                CheckSplitsRepSection(viewModel: viewModel, repId: rep.id, number: index + 1, focus: focus)
            }
            CheckSplitsTotals(distanceM: viewModel.totalDistanceM, timeMs: viewModel.totalTimeMs)
            if let blocker = viewModel.saveBlocker { GroupedError(text: blocker) }
            if let error = viewModel.errorMessage { GroupedError(text: error) }
        }
        .padding(.top, Tokens.Spacing.tight)
    }
}

/// One rep: Time, Metres, Split, and Remove rep while more than one is left.
private struct CheckSplitsRepSection: View {
    let viewModel: CheckSplitsViewModel
    let repId: UUID
    let number: Int
    let focus: FocusState<CheckSplitsView.Field?>.Binding
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    /// A field of this rep, looked up by id on every read and write, so a removal animating the
    /// list can't reach past its end.
    private func binding(_ field: WritableKeyPath<CheckSplitsViewModel.EditableRep, String>) -> Binding<String> {
        Binding(
            get: { viewModel.reps.first { $0.id == repId }?[keyPath: field] ?? "" },
            set: { value in
                guard let index = viewModel.reps.firstIndex(where: { $0.id == repId }) else { return }
                viewModel.reps[index][keyPath: field] = value
            })
    }

    var body: some View {
        if let rep = viewModel.reps.first(where: { $0.id == repId }) {
            GroupedSection(header: viewModel.isInterval ? "Rep \(number)" : "Piece") {
                GroupedRow(label: "Time") {
                    DurationTextField(placeholder: "1:45.0", text: binding(\.timeText), allowsTenths: true,
                                      focus: focus, field: .time(rep.id), alignment: .trailing)
                        .textStyle(Typography.detail)
                        .tabularNumerals()
                        .frame(width: Tokens.Grouped.valueWidth, height: Tokens.Grouped.rowHeight)
                }
                GroupedDivider()
                GroupedRow(label: "Metres") {
                    TextField("500", text: binding(\.metresText))
                        .keyboardType(.numberPad)
                        .focused(focus, equals: .metres(rep.id))
                        .textStyle(Typography.detail)
                        .tabularNumerals()
                        .multilineTextAlignment(.trailing)
                        .foregroundStyle(Tokens.Ink.primary)
                        .frame(width: Tokens.Grouped.valueWidth, height: Tokens.Grouped.rowHeight)
                }
                GroupedDivider()
                GroupedRow(label: "Split") {
                    GroupedValue(text: rep.splitMs.map { "\($0.formattedDurationMs) /500m" } ?? "—",
                                 showsChevron: false)
                }
                if viewModel.canRemoveReps {
                    GroupedDivider()
                    GroupedButtonRow(title: "Remove rep", isDestructive: true) {
                        focus.wrappedValue = nil
                        if reduceMotion {
                            viewModel.remove(rep.id)
                        } else {
                            withAnimation(Tokens.Motion.removeRep) { viewModel.remove(rep.id) }
                        }
                    }
                }
            }
        }
    }
}

/// "2,000m · 7:00.0 · 1:45.0 /500m": the post's totals once saved.
private struct CheckSplitsTotals: View {
    let distanceM: Int
    let timeMs: Int

    private var split: String {
        guard distanceM > 0, timeMs > 0 else { return "—" }
        return Int((Double(timeMs) * 500 / Double(distanceM)).rounded()).formattedDurationMs
    }

    var body: some View {
        GroupedSection(header: "Session total") {
            GroupedRow(label: "Total") {
                GroupedValue(text: "\(distanceM.formattedMetres) · \(timeMs.formattedDurationMs)", showsChevron: false)
            }
            GroupedRow(label: "Split") {
                GroupedValue(text: "\(split) /500m", showsChevron: false)
            }
        }
    }
}
