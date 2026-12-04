//
//  PlanErgPieceEditor.swift
//  Rowing Pals
//

import SwiftUI

/// Adding or changing one erg piece of a mixed session (decision 115): a time or a distance, an
/// optional rate and a note — "20:00 at rate 20" between the lifts of a circuit.
struct PlanErgPieceEditor: View {
    let original: PlanErgPiece?
    let onSave: (PlanErgPiece) -> Void
    let onDelete: (() -> Void)?

    @Environment(\.dismiss) private var dismiss
    @State private var measure: PlanErgPiece.Measure
    /// "20:00" for a time, "2000" for a distance.
    @State private var valueText: String
    @State private var rateText: String
    @State private var note: String
    @FocusState private var focusedTime: TimeField?

    private enum TimeField { case value }

    /// The stroke rates a piece can ask for, as a set workout's targets (user, 2026-10-12).
    static let rateRange = 10...70

    init(piece: PlanErgPiece?, onSave: @escaping (PlanErgPiece) -> Void, onDelete: (() -> Void)?) {
        original = piece
        self.onSave = onSave
        self.onDelete = onDelete
        _measure = State(initialValue: piece?.measure ?? .time)
        _valueText = State(initialValue: piece.map {
            $0.measure == .distance ? String($0.value) : DurationEntry.text(digits: DurationEntry.digits(milliseconds: $0.value))
        } ?? "")
        _rateText = State(initialValue: piece?.rate.map(String.init) ?? "")
        _note = State(initialValue: piece?.note ?? "")
    }

    var body: some View {
        VStack(spacing: 0) {
            PlanSheetHeader(title: original == nil ? "Add erg piece" : "Edit erg piece", canSave: piece != nil) {
                if let piece { onSave(piece); dismiss() }
            }
            ScrollView {
                VStack(alignment: .leading, spacing: Tokens.Grouped.groupGap) {
                    PillSegmentedControl(options: ["Time", "Distance"], selection: Binding(
                        get: { measure == .time ? 0 : 1 },
                        set: { measure = $0 == 0 ? .time : .distance; valueText = "" }
                    ))
                    .padding(.top, Tokens.Spacing.loose)

                    GroupedSection {
                        GroupedRow(label: measure == .time ? "Time" : "Distance") {
                            if measure == .time {
                                DurationTextField(placeholder: "20:00", text: $valueText, focus: $focusedTime,
                                                  field: .value, alignment: .trailing)
                                    .textStyle(Typography.detail)
                                    .tabularNumerals()
                                    .foregroundStyle(valueProblem == nil ? Tokens.Ink.primary : Tokens.System.error)
                                    .frame(width: Tokens.Grouped.valueWidth, height: Tokens.Grouped.rowHeight)
                            } else {
                                numberField("2000", text: $valueText, width: Tokens.Grouped.valueWidth,
                                            isInvalid: valueProblem != nil)
                                unit("m")
                            }
                        }
                        GroupedDivider()
                        GroupedRow(label: "Rate · optional") {
                            numberField("Any", text: $rateText, width: Tokens.Grouped.valueWidth,
                                        isInvalid: rateProblem != nil)
                        }
                    }

                    GroupedSection(header: "Note · optional") {
                        GroupedNotesRow(placeholder: "Steady, UT2", text: $note)
                    }

                    if let problem = valueProblem ?? rateProblem {
                        GroupedError(text: problem)
                    }

                    if let onDelete {
                        GroupedSection {
                            GroupedButtonRow(title: "Remove erg piece", isDestructive: true, isCentred: true) {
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

    // MARK: - Reading the fields

    private var value: Int? {
        switch measure {
        case .distance:
            Int(valueText.trimmingCharacters(in: .whitespaces)).flatMap { (100...100_000).contains($0) ? $0 : nil }
        case .time:
            DurationEntry.milliseconds(digits: DurationEntry.digits(from: valueText))
                .flatMap { (10_000...7_200_000).contains($0) ? $0 : nil }
        }
    }

    private var valueProblem: String? {
        guard !valueText.isEmpty, value == nil else { return nil }
        return measure == .distance ? "Enter a distance between 100 and 100,000 m." : "Enter a time between 0:10 and 2:00:00."
    }

    private var rate: Int? {
        Int(rateText.trimmingCharacters(in: .whitespaces))
    }

    private var rateProblem: String? {
        guard !rateText.trimmingCharacters(in: .whitespaces).isEmpty else { return nil }
        guard let rate, Self.rateRange.contains(rate) else {
            return "Invalid rate: enter a rate between \(Self.rateRange.lowerBound) and \(Self.rateRange.upperBound)."
        }
        return nil
    }

    /// The piece as entered, or nil while it can't be saved.
    private var piece: PlanErgPiece? {
        guard let value, rateProblem == nil else { return nil }
        let trimmedNote = note.trimmingCharacters(in: .whitespacesAndNewlines)
        return PlanErgPiece(measure: measure, value: value, rate: rate,
                            note: trimmedNote.isEmpty ? nil : String(trimmedNote.prefix(120)))
    }

    // MARK: - Building blocks

    private func unit(_ text: String) -> some View {
        Text(text)
            .textStyle(Typography.detail)
            .foregroundStyle(Tokens.Ink.secondary)
    }

    private func numberField(_ placeholder: String, text: Binding<String>, width: CGFloat,
                             isInvalid: Bool) -> some View {
        TextField(placeholder, text: text)
            .keyboardType(.numberPad)
            .multilineTextAlignment(.trailing)
            .textStyle(Typography.detail)
            .tabularNumerals()
            .foregroundStyle(isInvalid ? Tokens.System.error : Tokens.Ink.primary)
            .frame(width: width)
    }
}
