//
//  RowerDayChip.swift
//  Rowing Pals
//

import SwiftUI

/// One chip in a day of the open week (decision 115): the start time — or "Race" — over the
/// session's icon and its mark (the rower's answer, or for a coach how many are available). Brand for sessions, rank gold for a race; quieter once past.
struct RowerDayChip: View {
    let chip: RowerDayChipModel
    let isPast: Bool

    var body: some View {
        VStack(spacing: 2) {
            Text(topText)
                .textStyle(Typography.dayChip)
                .tabularNumerals()
                .foregroundStyle(isPast ? Tokens.Ink.faint : Tokens.Ink.primary)
                .lineLimit(1)
                .minimumScaleFactor(0.8)
            HStack(spacing: Tokens.RowerMonth.dotGap) {
                RPIconView(icon: icon, size: Tokens.RowerMonth.chipIcon)
                    .foregroundStyle(iconColor)
                mark
            }
        }
        .frame(maxWidth: .infinity, minHeight: Tokens.RowerMonth.chipHeight)
        .background(RoundedRectangle(cornerRadius: Tokens.RowerMonth.chipRadius, style: .continuous).fill(ground))
        .opacity(isPast ? Tokens.RowerMonth.pastOpacity : 1)
    }

    private var isRace: Bool { chip.kind == .race }

    private var topText: String {
        if isRace { return "Race" }
        if let time = chip.time { return time }
        return chip.kind == .session(.calendar) ? "Event" : "Any time"
    }

    private var icon: RPIcon {
        switch chip.kind {
        case .race: .flag
        case .session(let icon): icon
        }
    }

    private var iconColor: Color {
        if isPast { return Tokens.Ink.faint }
        return isRace ? Tokens.Accent.rank : Tokens.Accent.brand
    }

    private var ground: Color {
        if isPast { return Tokens.Surface.raised }
        return isRace ? Tokens.Accent.rankSoft : Tokens.Accent.brandSoft
    }

    @ViewBuilder
    private var mark: some View {
        switch chip.mark {
        case .available, .attended:
            RPIconView(icon: .check, size: Tokens.RowerMonth.chipMark, weight: 2.6)
                .foregroundStyle(Tokens.Accent.success)
        case .cant, .missed:
            RPIconView(icon: .close, size: Tokens.RowerMonth.chipMark, weight: 2.6)
                .foregroundStyle(Tokens.System.error)
        case .availableCount(let count):
            HStack(spacing: 1) {
                RPIconView(icon: .check, size: Tokens.RowerMonth.chipMark, weight: 2.6)
                Text("\(count)")
                    .textStyle(Typography.dayChip)
                    .tabularNumerals()
            }
            .foregroundStyle(isPast ? Tokens.Ink.faint : Tokens.Accent.success)
        case .open:
            Circle()
                .strokeBorder(Tokens.Ink.faint, lineWidth: Tokens.RowerMonth.openRingLine)
                .frame(width: Tokens.RowerMonth.openRing, height: Tokens.RowerMonth.openRing)
        case .none:
            EmptyView()
        }
    }
}
