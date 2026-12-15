//
//  ReviewRepRow.swift
//  Rowing Pals
//

import SwiftUI

/// One rep on Review, correctable: its time (typed like every time in the app, the colon put in as
/// you type), metres and rate; the split beside them is worked out from the time and metres.
/// Keeps its own text while typing, and hands a corrected rep back only when what's typed reads.
struct ReviewRepRow: View {
    let number: Int
    let rep: DraftRep
    /// Its monitor row doesn't add up: the time and metres are outlined for checking.
    let isDoubtful: Bool
    let onChange: (DraftRep) -> Void

    private enum Field: Hashable { case time, metres, rate }

    @State private var timeText: String
    @State private var metresText: String
    @State private var rateText: String
    @FocusState private var focus: Field?

    init(number: Int, rep: DraftRep, isDoubtful: Bool = false, onChange: @escaping (DraftRep) -> Void) {
        self.number = number
        self.rep = rep
        self.isDoubtful = isDoubtful
        self.onChange = onChange
        _timeText = State(initialValue: DurationEntry.text(entry: DurationEntry.entry(milliseconds: rep.timeMs)))
        _metresText = State(initialValue: String(rep.distanceM))
        _rateText = State(initialValue: rep.rate > 0 ? String(rep.rate) : "")
    }

    var body: some View {
        HStack(spacing: Tokens.Review.repFieldSpacing) {
            Text("\(number)")
                .textStyle(Typography.statLabel)
                .tabularNumerals()
                .foregroundStyle(Tokens.Ink.faint)
                .frame(width: Tokens.Review.repNumberColumn, alignment: .leading)
            DurationTextField(placeholder: "0:00.0", text: $timeText, allowsTenths: true, focus: $focus, field: .time)
                .foregroundStyle(Tokens.Ink.primary)
                .repFieldBox(highlighted: isDoubtful)
                .frame(maxWidth: .infinity)
            TextField("m", text: $metresText)
                .textStyle(Typography.bodyV3)
                .tabularNumerals()
                .keyboardType(.numberPad)
                .focused($focus, equals: .metres)
                .repFieldBox(highlighted: isDoubtful)
                .frame(maxWidth: .infinity)
            Text(rep.splitMs > 0 ? WorkoutRules.splitTenthsText(rep.splitMs) : "—")
                .textStyle(Typography.bodyV3)
                .tabularNumerals()
                .foregroundStyle(Tokens.Ink.secondary)
                .lineLimit(1)
                .minimumScaleFactor(0.8)
                .frame(maxWidth: .infinity, alignment: .leading)
            TextField("–", text: $rateText)
                .textStyle(Typography.bodyV3)
                .tabularNumerals()
                .keyboardType(.numberPad)
                .focused($focus, equals: .rate)
                .repFieldBox()
                .frame(maxWidth: .infinity)
        }
        .padding(.top, Tokens.Spacing.tight)
        .onChange(of: timeText) { commit() }
        .onChange(of: metresText) { commit() }
        .onChange(of: rateText) { commit() }
        .onChange(of: focus) { _, new in
            // Leaving a field that doesn't read puts back what the rep had.
            guard new == nil else { return }
            timeText = DurationEntry.text(entry: DurationEntry.entry(milliseconds: rep.timeMs))
            metresText = String(rep.distanceM)
            rateText = rep.rate > 0 ? String(rep.rate) : ""
        }
        .accessibilityElement(children: .contain)
        .accessibilityLabel(isDoubtful ? "Rep \(number), doesn't add up, check it" : "Rep \(number)")
    }

    /// Hands back the rep as typed, once every field reads and something changed.
    private func commit() {
        guard focus != nil,
              let time = DurationEntry.milliseconds(entry: DurationEntry.entry(from: timeText, allowsTenths: true)), time > 0,
              let metres = Int(metresText.filter(\.isNumber)), metres > 0
        else { return }
        let rate = Int(rateText.filter(\.isNumber)) ?? 0
        guard (0...99).contains(rate) else { return }
        let corrected = DraftRep(distanceM: metres, timeMs: time, rate: rate)
        if corrected != rep { onChange(corrected) }
    }
}

private extension View {
    /// A compact input box for a rep's field: the Review field box's look, narrower so four fit.
    func repFieldBox(highlighted: Bool = false) -> some View {
        let shape = RoundedRectangle(cornerRadius: Tokens.Radius.input, style: .continuous)
        return padding(.horizontal, Tokens.Review.repFieldPadding)
            .frame(maxWidth: .infinity, minHeight: Tokens.Size.minTap, alignment: .leading)
            .background(shape.fill(Tokens.Surface.card))
            .overlay { shape.strokeBorder(highlighted ? Tokens.Accent.brand : Tokens.Surface.line,
                                                  lineWidth: highlighted ? Tokens.Review.repFieldHighlight : Tokens.Grouped.hairline) }
    }
}
