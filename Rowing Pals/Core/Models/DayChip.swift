//
//  DayChip.swift
//  Rowing Pals
//

import Foundation

/// One named session inside a day of the wide Calendar's month (decision 118): "Ergs 06:30",
/// "3×2k", "Water 16:00", or a race or event's name (the view draws its flag).
nonisolated struct DayChip: Equatable {
    enum Kind: Equatable {
        case practice, workout, water, event
    }

    let kind: Kind
    let text: String
}
