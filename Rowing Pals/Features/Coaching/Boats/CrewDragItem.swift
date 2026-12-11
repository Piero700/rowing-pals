//
//  CrewDragItem.swift
//  Rowing Pals
//

import CoreTransferable
import Foundation
import UniformTypeIdentifiers

/// What a crewing drag carries (decision 118): a seat of one boat, or a rower from the list. A seat
/// names the boat it came from, so a boat only accepts seat drags of its own.
struct CrewDragItem: Codable, Equatable, Transferable {
    enum Source: Codable, Equatable {
        case seat(boat: String, seat: Int)
        case person(UUID)
    }

    let source: Source

    static var transferRepresentation: some TransferRepresentation {
        CodableRepresentation(contentType: .json)
    }
}
