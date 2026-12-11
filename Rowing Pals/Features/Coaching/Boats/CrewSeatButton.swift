//
//  CrewSeatButton.swift
//  Rowing Pals
//

import SwiftUI

/// The button under a seat of the crewing drawing (decision 88): the rower's first name, a note or
/// their side, and their predicted 2k (decision 118), or the empty seat, dashed. Tapping chooses the
/// seat; a filled seat can be dragged, and any seat takes a drop. The phone's crew card and the wide
/// screen's band both use it; the band grows it with its seat spacing (`scale`).
struct CrewSeatButton: View {
    let viewModel: CrewBoatViewModel
    let seat: Int
    let time: String?
    var scale: CGFloat = 1
    let onDrop: (CrewDragItem) -> Bool

    private static let shape = RoundedRectangle(cornerRadius: Tokens.Boat.seatButtonRadius, style: .continuous)

    var body: some View {
        let person = viewModel.member(viewModel.seats[seat])
        let button = Button {
            viewModel.selectedSeat = seat
        } label: {
            label(person)
        }
        .buttonStyle(IconPressStyle())
        .accessibilityLabel(person.map { "\(BoatRules.seatName(seat, type: viewModel.type)): \($0.displayName)"
                                + (time.map { ", 2k \($0)" } ?? "") }
                            ?? "\(BoatRules.seatTitle(seat, type: viewModel.type)), empty")
        .accessibilityAddTraits(viewModel.selectedSeat == seat ? .isSelected : [])
        .dropDestination(for: CrewDragItem.self) { items, _ in
            guard let item = items.first else { return false }
            return onDrop(item)
        }
        if person != nil {
            button.draggable(CrewDragItem(source: .seat(boat: viewModel.boatKey, seat: seat)))
        } else {
            button
        }
    }

    private func label(_ person: ClubMember?) -> some View {
        let isSelected = viewModel.selectedSeat == seat
        return Group {
            if let person {
                filled(person)
            } else {
                empty
            }
        }
        .frame(maxWidth: .infinity, minHeight: Tokens.Boat.seatButtonHeight * scale)
        .background(Self.shape.fill(person == nil ? Color.clear : Tokens.Base.ground))
        .overlay {
            if person == nil || isSelected {
                Self.shape.strokeBorder(Tokens.Accent.brand,
                                        style: StrokeStyle(lineWidth: isSelected ? Tokens.Boat.selectedLineWidth : 1.5,
                                                           dash: person == nil ? Tokens.Boat.dash : []))
            } else {
                Self.shape.strokeBorder(Tokens.Surface.cardEdge, lineWidth: Tokens.Grouped.hairline)
            }
        }
        .contentShape(Self.shape)
    }

    private func filled(_ person: ClubMember) -> some View {
        let seatSide = viewModel.side(of: seat)
        return VStack(spacing: 2) {
            Text(BoatRules.firstName(person.displayName))
                .textStyle(Typography.rowTitle.scaled(scale))
                .foregroundStyle(Tokens.Ink.primary)
                .lineLimit(1)
                .minimumScaleFactor(0.75)
            if let note = BoatRules.seatNote(person.side, seat: seat, seatSide: seatSide) {
                Text(note)
                    .textStyle(Typography.statLabel.scaled(scale))
                    .fontWeight(.semibold)
                    .foregroundStyle(Tokens.Ink.primary)
                    .multilineTextAlignment(.center)
                    .lineLimit(2)
                    .minimumScaleFactor(0.8)
                    .padding(.horizontal, 6)
                    .background(RoundedRectangle(cornerRadius: 6, style: .continuous).fill(Tokens.Surface.raised))
            } else if let caption = BoatRules.role(seat, type: viewModel.type)
                        ?? person.side.map({ $0 == .both ? "Both sides" : $0.label }) {
                Text(caption)
                    .textStyle(Typography.statLabel.scaled(scale))
                    .foregroundStyle(Tokens.Ink.secondary)
                    .lineLimit(1)
                    .minimumScaleFactor(0.8)
            }
            // The predicted 2k under the name and side.
            if let time {
                Text(time)
                    .textStyle(Typography.statLabel.scaled(scale))
                    .monospacedDigit()
                    .foregroundStyle(Tokens.Accent.records)
                    .lineLimit(1)
            }
        }
        .padding(.horizontal, 4)
        .padding(.vertical, 6)
    }

    private var empty: some View {
        VStack(spacing: 0) {
            Text(BoatRules.seatTitle(seat, type: viewModel.type))
                .textStyle(Typography.meta.scaled(scale))
                .fontWeight(.semibold)
                .lineLimit(1)
                .minimumScaleFactor(0.8)
            if let seatSide = viewModel.side(of: seat) {
                Text(seatSide.label)
                    .textStyle(Typography.statLabel.scaled(scale))
                    .lineLimit(1)
                    .minimumScaleFactor(0.8)
            }
        }
        .foregroundStyle(Tokens.Accent.brand)
        .padding(.horizontal, 4)
    }
}
