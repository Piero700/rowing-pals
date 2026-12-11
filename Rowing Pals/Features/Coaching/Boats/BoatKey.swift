//
//  BoatKey.swift
//  Rowing Pals
//

import Foundation

/// Names one boat the Boats workspace can edit (decision 118): a boat in a water session, or a saved
/// boat. Its `dragID` is the editor's `CrewBoatViewModel.boatKey`, which a seat drag carries.
enum BoatKey: Hashable {
    case session(session: UUID, boat: UUID)
    case saved(UUID)

    /// The boat a page opens (`mode`); nil for a new boat, which no draft can hold yet.
    init?(mode: CrewBoatViewModel.Mode) {
        switch mode {
        case .session(let session, let boat?): self = .session(session: session, boat: boat)
        case .saved(let id?): self = .saved(id)
        default: return nil
        }
    }

    var mode: CrewBoatViewModel.Mode {
        switch self {
        case .session(let session, let boat): .session(session, boat: boat)
        case .saved(let id): .saved(id)
        }
    }

    /// The water session the boat belongs to; nil for a saved boat.
    var sessionId: UUID? {
        if case .session(let session, _) = self { session } else { nil }
    }

    /// The boat's own id (a session boat's or a saved boat's).
    var boatId: UUID {
        switch self {
        case .session(_, let boat): boat
        case .saved(let id): id
        }
    }

    /// Matches `CrewBoatViewModel.boatKey` and `CrewDragItem.Source.seat(boat:)`.
    var dragID: String { boatId.uuidString }
}
