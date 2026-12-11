//
//  SameSessionBoat.swift
//  Rowing Pals
//

import SwiftUI

/// One of the session's other boats on the wide screen (decision 118), drawn as the Feed draws a boat
/// with each rower's 2k under their name. It shows the boat's draft when it is open in the workspace,
/// so a move between boats shows on both at once. Every seat takes a drop and a filled seat can be
/// dragged; tapping the boat shows it.
struct SameSessionBoat: View {
    let boat: SessionBoat
    let key: BoatKey
    let viewModel: CoachBoatsViewModel
    let workspace: BoatsWorkspace
    let onChoose: (BoatKey) -> Void

    private static let shape = RoundedRectangle(cornerRadius: Tokens.Boat.cardRadius, style: .continuous)

    var body: some View {
        let editor = workspace.editor(for: key).flatMap { $0.isReady ? $0 : nil }
        let setup = editor?.setup ?? boat.setup
        let seats = editor?.seats ?? Dictionary(boat.seats.map { ($0.seat, $0.userId) }, uniquingKeysWith: { first, _ in first })
        let names = seats.mapValues { person in
            BoatRules.firstName(editor?.member(person)?.displayName ?? viewModel.names[person])
        }
        let times = editor?.seatTimes ?? seats.compactMapValues { CrewBoatViewModel.predictedTime(viewModel.predictions[$0]) }
        VStack(alignment: .leading, spacing: Tokens.Spacing.tight) {
            Button {
                onChoose(key)
            } label: {
                HStack(alignment: .firstTextBaseline, spacing: Tokens.Spacing.tight) {
                    Text(editor?.name ?? boat.name)
                        .textStyle(Typography.name)
                        .foregroundStyle(Tokens.Ink.primary)
                        .fixedSize(horizontal: false, vertical: true)
                    BrandChip(text: setup.type.label)
                    if editor?.isDirty == true {
                        Text("Not saved")
                            .textStyle(Typography.chip)
                            .foregroundStyle(Tokens.Ink.primary)
                    }
                    Spacer(minLength: 0)
                    RPIconView(icon: .chevronRight, size: Tokens.Icon.small)
                        .foregroundStyle(Tokens.Ink.faint)
                }
                .frame(minHeight: Tokens.Size.minTap)
                .contentShape(Rectangle())
            }
            .buttonStyle(IconPressStyle())
            .accessibilityHint("Shows this boat")
            SidewaysBoatStrip(setup: setup, names: names, colour: editor?.colour ?? boat.colour, times: times) { layout in
                ForEach(BoatRules.seatsSternToBow(setup.type), id: \.self) { seat in
                    seatZone(seat, person: seats[seat], width: zoneWidth(seat, type: setup.type), height: layout.height)
                        .position(x: layout.xs[seat] ?? 0, y: layout.height / 2)
                }
            }
            .disabled(workspace.isSaving)
        }
        .padding(.horizontal, Tokens.Spacing.loose)
        .padding(.bottom, Tokens.Spacing.tight)
        .background(Self.shape.fill(Tokens.Surface.card))
        .overlay { Self.shape.strokeBorder(Tokens.Surface.cardEdge, lineWidth: Tokens.Grouped.hairline) }
    }

    /// As wide as the gap to its neighbours: the cox and the stroke sit closer together.
    private func zoneWidth(_ seat: Int, type: BoatType) -> CGFloat {
        let hasCox = BoatRules.seats(type).contains(0)
        return hasCox && (seat == 0 || seat == type.rowers) ? Tokens.Boat.sidewaysCoxStep : Tokens.Boat.sidewaysSeatSpacing
    }

    /// A seat's column of the drawing: takes drops, and a filled one can be dragged. Tapping it shows the boat.
    @ViewBuilder
    private func seatZone(_ seat: Int, person: UUID?, width: CGFloat, height: CGFloat) -> some View {
        let zone = Color.clear
            .frame(width: width, height: height)
            .contentShape(Rectangle())
            .onTapGesture { onChoose(key) }
            .dropDestination(for: CrewDragItem.self) { items, _ in
                guard let item = items.first else { return false }
                return workspace.drop(item, on: key, seat: seat)
            }
            .accessibilityHidden(true)
        if person != nil {
            zone.draggable(CrewDragItem(source: .seat(boat: key.dragID, seat: seat)))
        } else {
            zone
        }
    }
}
