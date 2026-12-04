//
//  PlanExerciseEditor.swift
//  Rowing Pals
//

import SwiftUI

/// Adding or changing one exercise of a weights or mixed session (decision 116): its name (or a quick
/// pick), sets, reps or seconds, the load and a note. Done sits top right; Remove exercise at the
/// foot when changing one.
struct PlanExerciseEditor: View {
    let original: PlanExercise?
    let onSave: (PlanExercise) -> Void
    let onDelete: (() -> Void)?

    @Environment(\.dismiss) private var dismiss
    @State private var name: String
    @State private var sets: Int
    @State private var reps: Int
    @State private var unit: PlanExercise.Unit
    /// nil = None.
    @State private var loadKind: ExerciseLoad.Kind?
    @State private var loadText: String
    @State private var note: String

    /// Quick picks for the name.
    static let names = ["Back squat", "Deadlift", "Bench pull", "Power clean", "Leg press", "Lunges", "Core"]
    private static let loadOptions: [ExerciseLoad.Kind?] = [.kg, .percent, .bodyweight, nil]

    init(exercise: PlanExercise?, onSave: @escaping (PlanExercise) -> Void, onDelete: (() -> Void)?) {
        original = exercise
        self.onSave = onSave
        self.onDelete = onDelete
        _name = State(initialValue: exercise?.name ?? "")
        _sets = State(initialValue: exercise?.sets ?? 3)
        _reps = State(initialValue: exercise?.reps ?? 8)
        _unit = State(initialValue: exercise?.unit ?? .reps)
        _loadKind = State(initialValue: exercise?.load?.kind)
        _loadText = State(initialValue: exercise?.load?.value.map(Self.shown) ?? "")
        _note = State(initialValue: exercise?.note ?? "")
    }

    var body: some View {
        VStack(spacing: 0) {
            PlanSheetHeader(title: original == nil ? "Add exercise" : "Edit exercise", canSave: exercise != nil) {
                if let exercise { onSave(exercise); dismiss() }
            }
            ScrollView {
                VStack(alignment: .leading, spacing: Tokens.Grouped.groupGap) {
                    GroupedSection {
                        GroupedTextRow(label: "Name", placeholder: "Back squat", text: $name)
                        GroupedDivider()
                        GroupedChipsRow {
                            ForEach(Self.names, id: \.self) { pick in
                                Button(pick) { name = pick }
                                    .buttonStyle(.rpPill(isOn: name == pick, minHeight: Tokens.Size.compactSegment))
                            }
                        }
                    }
                    .padding(.top, Tokens.Spacing.loose)

                    GroupedSection {
                        countRow("Sets", value: $sets, range: 1...20, step: 1)
                        GroupedDivider()
                        PillSegmentedControl(options: ["Reps", "Seconds"], selection: Binding(
                            get: { unit == .reps ? 0 : 1 },
                            set: { unit = $0 == 0 ? .reps : .seconds }
                        ))
                        .padding(Tokens.Spacing.tight)
                        GroupedDivider()
                        countRow(unit == .reps ? "Reps" : "Seconds", value: $reps, range: 1...100,
                                 step: unit == .reps ? 1 : 5)
                    }

                    GroupedSection(header: "Load") {
                        PillSegmentedControl(options: ["kg", "% of max", "Bodyweight", "None"], selection: Binding(
                            get: { Self.loadOptions.firstIndex(of: loadKind) ?? 3 },
                            set: { loadKind = Self.loadOptions[$0]; loadText = "" }
                        ))
                        .padding(Tokens.Spacing.tight)
                        if loadKind == .kg || loadKind == .percent {
                            GroupedDivider()
                            GroupedRow(label: loadKind == .kg ? "Weight" : "Percent of max") {
                                TextField(loadKind == .kg ? "40" : "70", text: $loadText)
                                    .keyboardType(.decimalPad)
                                    .multilineTextAlignment(.trailing)
                                    .textStyle(Typography.detail)
                                    .tabularNumerals()
                                    .foregroundStyle(loadProblem == nil ? Tokens.Ink.primary : Tokens.System.error)
                                    .frame(width: Tokens.Grouped.valueWidth)
                                Text(loadKind == .kg ? "kg" : "%")
                                    .textStyle(Typography.detail)
                                    .foregroundStyle(Tokens.Ink.secondary)
                            }
                        }
                    }

                    GroupedSection(header: "Note · optional") {
                        GroupedNotesRow(placeholder: "Slow on the way down", text: $note)
                    }

                    if let loadProblem {
                        GroupedError(text: loadProblem)
                    }

                    if let onDelete {
                        GroupedSection {
                            GroupedButtonRow(title: "Remove exercise", isDestructive: true, isCentred: true) {
                                onDelete()
                                dismiss()
                            }
                        }
                    }
                }
                .padding(.horizontal, Tokens.Spacing.screen)
                .padding(.bottom, Tokens.Spacing.group)
            }
            .scrollIndicators(.hidden)
        }
        .background(Tokens.Base.ground)
        .presentationBackground(Tokens.Base.ground)
        .presentationDragIndicator(.visible)
        .dismissesKeyboardOnTap()
    }

    private func countRow(_ label: String, value: Binding<Int>, range: ClosedRange<Int>, step: Int) -> some View {
        GroupedRow(label: label) {
            Text("\(value.wrappedValue)")
                .textStyle(Typography.detail)
                .tabularNumerals()
                .foregroundStyle(Tokens.Ink.primary)
            Stepper(label, value: value, in: range, step: step)
                .labelsHidden()
        }
    }

    // MARK: - Reading the fields

    private var loadValue: Double? {
        Double(loadText.trimmingCharacters(in: .whitespaces).replacingOccurrences(of: ",", with: "."))
    }

    private var loadProblem: String? {
        guard loadKind == .kg || loadKind == .percent, !loadText.isEmpty else { return nil }
        guard let value = loadValue else { return "Enter the load as a number." }
        if loadKind == .kg && !(0.5...500).contains(value) { return "Enter a weight between 0.5 and 500 kg." }
        if loadKind == .percent && !(1...150).contains(value) { return "Enter a percentage between 1 and 150." }
        return nil
    }

    /// The exercise as entered, or nil while it can't be saved.
    private var exercise: PlanExercise? {
        let trimmedName = name.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmedName.isEmpty, trimmedName.count <= 40, loadProblem == nil else { return nil }
        let load: ExerciseLoad?
        switch loadKind {
        case .none: load = nil
        case .bodyweight: load = ExerciseLoad(kind: .bodyweight, value: nil)
        case .some(let kind):
            guard let value = loadValue else { return nil }
            load = ExerciseLoad(kind: kind, value: value)
        }
        let trimmedNote = note.trimmingCharacters(in: .whitespacesAndNewlines)
        return PlanExercise(name: trimmedName, sets: sets, reps: reps, unit: unit, load: load,
                            note: trimmedNote.isEmpty ? nil : String(trimmedNote.prefix(120)))
    }

    /// "40", "42.5".
    nonisolated private static func shown(_ value: Double) -> String {
        value.rounded() == value ? "\(Int(value))" : String(format: "%.1f", value)
    }
}
