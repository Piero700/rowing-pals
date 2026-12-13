//
//  RowerCard.swift
//  Rowing Pals
//

import PaceEngine
import SwiftUI

/// One rower on Coaching's Rowers list (CoachRowers): who they are and their squads, this
/// week's km against their target with a bar (red while behind the pro-rata target, decision
/// 43), sessions, their 2k PB, the Pace Engine's 2k prediction, and any flags.
///
/// Attendance, the canvas's right-hand figure, is the share of set workouts posted for and
/// practices attended over the last 8 weeks (decision 62).
struct RowerCard: View {
    let rower: CoachRower
    var attendance: WorkoutAttendance?
    /// Wide: the rower whose page is open beside the list.
    var isSelected = false

    private static let cardShape = RoundedRectangle(cornerRadius: Tokens.Radius.card, style: .continuous)

    @Environment(\.layoutWidth) private var layoutWidth

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            // The phone's card: every row on one line, long text cut short (as before decision 118).
            // Only in the wide window's narrow list pane does a row restack instead of cutting.
            if layoutWidth == .wide {
                ViewThatFits(in: .horizontal) {
                    identityRow
                    HStack(alignment: .top, spacing: Tokens.Spacing.loose) {
                        avatar
                        VStack(alignment: .leading, spacing: Tokens.Spacing.line) {
                            nameText
                            subtitleText
                            attendanceText
                        }
                        Spacer(minLength: 0)
                    }
                }
            } else {
                identityRow
            }

            Group {
                if layoutWidth == .wide {
                    ViewThatFits(in: .horizontal) {
                        weekRow
                        VStack(alignment: .leading, spacing: Tokens.Spacing.line) {
                            kmText
                            sessionsText
                        }
                    }
                } else {
                    weekRow
                }
            }
            .padding(.top, Tokens.Spacing.loose)
            .padding(.bottom, Tokens.Spacing.caption)

            TargetBar(metres: rower.weekMetres, target: rower.weeklyTargetM, isBehind: rower.isBehindTarget)

            Group {
                if layoutWidth == .wide {
                    ViewThatFits(in: .horizontal) {
                        twoKRow
                        VStack(alignment: .leading, spacing: Tokens.Spacing.line) {
                            pbText
                            predictedText
                        }
                    }
                } else {
                    twoKRow
                }
            }
            .padding(.top, Tokens.Spacing.loose)

            if !rower.flags.isEmpty {
                WrapLayout(spacing: Tokens.Spacing.chip) {
                    ForEach(rower.flags, id: \.self) { flag in
                        FlagChip(text: flag.chipText, isWarning: flag.isWarning)
                    }
                }
                .padding(.top, Tokens.Spacing.loose)
            }
        }
        .padding(Tokens.Spacing.card)
        .background(Self.cardShape.fill(Tokens.Surface.card))
        .overlay {
            if isSelected {
                Self.cardShape.strokeBorder(Tokens.Accent.brand, lineWidth: Tokens.Wide.selectedEdge)
            } else {
                Self.cardShape.strokeBorder(Tokens.Surface.cardEdge, lineWidth: Tokens.Grouped.hairline)
            }
        }
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(isSelected ? .isSelected : [])
    }

    private var identityRow: some View {
        HStack(spacing: Tokens.Spacing.loose) {
            avatar
            VStack(alignment: .leading, spacing: Tokens.Spacing.line) {
                nameText.lineLimit(1)
                subtitleText.lineLimit(1)
            }
            Spacer(minLength: 0)
            attendanceText.lineLimit(1)
        }
    }

    private var weekRow: some View {
        HStack(alignment: .firstTextBaseline) {
            kmText
            Spacer(minLength: Tokens.Spacing.tight)
            sessionsText
        }
    }

    private var twoKRow: some View {
        HStack(alignment: .firstTextBaseline) {
            pbText
            Spacer(minLength: Tokens.Spacing.tight)
            predictedText
        }
    }

    private var avatar: some View {
        AvatarPlaceholder(diameter: Tokens.Size.rowerCardAvatar, name: rower.displayName, userId: rower.id)
    }

    private var nameText: some View {
        Text(rower.displayName)
            .textStyle(Typography.rowTitle)
            .foregroundStyle(Tokens.Ink.primary)
    }

    private var subtitleText: some View {
        Text(CoachRowerText.subtitle(rower))
            .textStyle(Typography.meta)
            .foregroundStyle(Tokens.Ink.secondary)
    }

    @ViewBuilder private var attendanceText: some View {
        if let text = attendance?.text {
            Text(text)
                .textStyle(Typography.meta)
                .tabularNumerals()
                .foregroundStyle(Tokens.Ink.secondary)
        }
    }

    private var kmText: some View {
        (Text(CoachRowerText.km(rower.weekMetres))
            .font(Typography.meta.font.weight(.semibold))
            .foregroundStyle(Tokens.Ink.primary)
         + Text(" / \(CoachRowerText.km(rower.weeklyTargetM, decimals: false)) km this week")
            .font(Typography.meta.font)
            .foregroundStyle(Tokens.Ink.secondary))
            .tabularNumerals()
    }

    private var sessionsText: some View {
        Text("\(rower.weekSessions) session\(rower.weekSessions == 1 ? "" : "s")")
            .textStyle(Typography.meta)
            .tabularNumerals()
            .foregroundStyle(Tokens.Ink.secondary)
    }

    private var pbText: some View {
        (Text("2k PB ").font(Typography.meta.font).foregroundStyle(Tokens.Ink.secondary)
         + Text(rower.twoKBestMs.map(\.formattedDurationMs) ?? "—")
            .font(Typography.meta.font.weight(.semibold))
            .foregroundStyle(Tokens.Ink.primary))
            .tabularNumerals()
    }

    private var predictedText: some View {
        (Text("Predicted ").font(Typography.meta.font).foregroundStyle(Tokens.Ink.secondary)
         + Text(CoachRowerText.prediction(rower.prediction))
            .font(Typography.meta.font.weight(.semibold))
            .foregroundStyle(Tokens.Accent.records))
            .tabularNumerals()
    }
}
