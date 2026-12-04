//
//  PracticePlanSection.swift
//  Rowing Pals
//

import SwiftUI

/// The Plan card of a weights or mixed session's editor (decision 115): one row per item in order —
/// "Back squat" with "4 × 6 · 70%", or "Erg" with "20:00 · rate 20" — tapped to change, dragged
/// (or long-pressed: Move up / Move down) to reorder; then Add exercise, Add erg piece (mixed only)
/// and, in a mixed session, how many rounds.
struct PracticePlanSection: View {
    let kind: PracticeKind
    @Binding var plan: [PlanEntry]
    @Binding var rounds: Int

    /// The item being added or changed in a sheet.
    @State private var editing: Editing?

    private struct Editing: Identifiable {
        enum What { case exercise, erg }
        let id = UUID()
        let entryId: UUID?
        let what: What
        let item: PlanItem?
    }

    var body: some View {
        VStack(alignment: .leading, spacing: Tokens.Grouped.groupGap) {
            GroupedSection(
                header: "Plan",
                hint: plan.count > 1 ? "Drag a row to move it, or touch and hold it." : nil
            ) {
                if plan.isEmpty {
                    Text(kind == .mixed ? "No exercises or erg pieces yet" : "No exercises yet")
                        .textStyle(Typography.detail)
                        .foregroundStyle(Tokens.Ink.secondary)
                        .padding(.horizontal, Tokens.Grouped.rowPadding)
                        .frame(maxWidth: .infinity, minHeight: Tokens.Grouped.rowHeight, alignment: .leading)
                }
                ForEach(plan) { entry in
                    if entry.id != plan.first?.id { GroupedDivider() }
                    PracticePlanRow(entry: entry) { open(entry) }
                        .draggable(entry.id.uuidString)
                        .dropDestination(for: String.self) { ids, _ in
                            guard let moved = ids.first.flatMap(UUID.init(uuidString:)) else { return false }
                            move(moved, to: entry.id)
                            return true
                        }
                        .contextMenu { menu(for: entry) }
                }
                // Each brings its own hairline (decision 97).
                Group {
                    CardLinkRow(icon: .plus, title: "Add exercise") {
                        editing = Editing(entryId: nil, what: .exercise, item: nil)
                    }
                    if kind == .mixed {
                        CardLinkRow(icon: .plus, title: "Add erg piece") {
                            editing = Editing(entryId: nil, what: .erg, item: nil)
                        }
                    }
                }
                .padding(.horizontal, Tokens.Grouped.rowPadding)
            }
            if kind == .mixed {
                GroupedSection(hint: "The whole plan, start to finish, this many times.") {
                    GroupedRow(label: "Rounds") {
                        Text("\(rounds)")
                            .textStyle(Typography.detail)
                            .tabularNumerals()
                            .foregroundStyle(Tokens.Ink.primary)
                        Stepper("Rounds", value: $rounds, in: 1...20)
                            .labelsHidden()
                    }
                }
            }
        }
        .sheet(item: $editing) { editing in
            sheet(for: editing)
                .presentationDetents([.large])
        }
    }

    @ViewBuilder
    private func sheet(for editing: Editing) -> some View {
        let remove: (() -> Void)? = editing.entryId.map { id in { plan.removeAll { $0.id == id } } }
        switch editing.what {
        case .exercise:
            let original: PlanExercise? = if case .exercise(let exercise) = editing.item { exercise } else { nil }
            PlanExerciseEditor(exercise: original, onSave: { save(.exercise($0), entryId: editing.entryId) }, onDelete: remove)
        case .erg:
            let original: PlanErgPiece? = if case .erg(let piece) = editing.item { piece } else { nil }
            PlanErgPieceEditor(piece: original, onSave: { save(.erg($0), entryId: editing.entryId) }, onDelete: remove)
        }
    }

    @ViewBuilder
    private func menu(for entry: PlanEntry) -> some View {
        if let index = plan.firstIndex(of: entry) {
            if index > 0 {
                Button("Move up") { plan.swapAt(index, index - 1) }
            }
            if index < plan.count - 1 {
                Button("Move down") { plan.swapAt(index, index + 1) }
            }
            Button("Remove", role: .destructive) { plan.removeAll { $0.id == entry.id } }
        }
    }

    private func open(_ entry: PlanEntry) {
        switch entry.item {
        case .exercise: editing = Editing(entryId: entry.id, what: .exercise, item: entry.item)
        case .erg: editing = Editing(entryId: entry.id, what: .erg, item: entry.item)
        }
    }

    private func save(_ item: PlanItem, entryId: UUID?) {
        if let entryId, let index = plan.firstIndex(where: { $0.id == entryId }) {
            plan[index].item = item
        } else {
            plan.append(PlanEntry(item: item))
        }
    }

    /// Puts the dragged item where `target` is.
    private func move(_ moved: UUID, to target: UUID) {
        guard moved != target,
              let from = plan.firstIndex(where: { $0.id == moved }),
              let to = plan.firstIndex(where: { $0.id == target }) else { return }
        let entry = plan.remove(at: from)
        plan.insert(entry, at: to)
    }
}
