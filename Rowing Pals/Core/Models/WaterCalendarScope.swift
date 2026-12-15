//
//  WaterCalendarScope.swift
//  Rowing Pals
//

import Foundation

/// Which water sessions the rower's Calendar shows (decision 79): the ones they're seated in, or the
/// whole club's. The owner, co-owners, admins and coaches who row can choose (Settings → Boats), and
/// so can a cox, who sees only published boats (decision 131); everyone else sees their own. Kept on
/// the phone.
enum WaterCalendarScope: String, CaseIterable {
    case mine, club

    static let storageKey = "waterCalendarScope"

    var label: String {
        switch self {
        case .mine: "Mine"
        case .club: "Whole club"
        }
    }

    /// As a cox reads it.
    var coxLabel: String {
        switch self {
        case .mine: "Only my boat"
        case .club: "Every boat"
        }
    }

    /// Whether this person may see the whole club's water sessions: a coach, or the owner, a
    /// co-owner or an admin (as the database's `can_see_club_water`), or a cox (`is_club_cox`).
    static func canChoose(isCoach: Bool, clubRole: ClubRole, side: RowingSide? = nil) -> Bool {
        isCoach || clubRole >= .admin || side == .cox
    }

    /// A cox who isn't also one of the others: "Only my boat" hides the other boats everywhere.
    static func isCoxOnly(isCoach: Bool, clubRole: ClubRole, side: RowingSide?) -> Bool {
        side == .cox && !canChoose(isCoach: isCoach, clubRole: clubRole)
    }

    /// What is kept on this phone; the whole club's until changed.
    static var stored: WaterCalendarScope {
        UserDefaults.standard.string(forKey: storageKey).flatMap(WaterCalendarScope.init(rawValue:)) ?? .club
    }

    /// What the Calendar loads: the chosen scope for those who may choose, else their own.
    static func resolved(_ preferred: WaterCalendarScope, isCoach: Bool, clubRole: ClubRole, side: RowingSide? = nil) -> WaterCalendarScope {
        canChoose(isCoach: isCoach, clubRole: clubRole, side: side) ? preferred : .mine
    }
}
