//
//  AvailabilityDay.swift
//  Rowing Pals
//

/// The day a club's rowers are asked "Say which sessions you can make next week" at 18:00, or never
/// (decision 131). Mirrors `clubs.availability_day`: 1 Monday … 7 Sunday, null for never.
nonisolated enum AvailabilityDay: Int, CaseIterable, Hashable {
    case monday = 1, tuesday, wednesday, thursday, friday, saturday, sunday
    case never = 0

    var label: String {
        switch self {
        case .monday: "Monday"
        case .tuesday: "Tuesday"
        case .wednesday: "Wednesday"
        case .thursday: "Thursday"
        case .friday: "Friday"
        case .saturday: "Saturday"
        case .sunday: "Sunday"
        case .never: "Off"
        }
    }

    /// What the database stores; nil for never.
    var stored: Int? { self == .never ? nil : rawValue }

    init(stored: Int?) { self = stored.flatMap(AvailabilityDay.init(rawValue:)) ?? .never }
}
