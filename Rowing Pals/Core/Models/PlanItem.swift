//
//  PlanItem.swift
//  Rowing Pals
//

import Foundation

/// One item of a weights or mixed session's plan (decision 115), in order: an exercise, or (in a
/// mixed session) an erg piece. Stored flat in `practices.plan` with a `"type"` of `"exercise"` or
/// `"erg"` beside the item's own fields.
nonisolated enum PlanItem: Codable, Hashable, Sendable {
    case exercise(PlanExercise)
    case erg(PlanErgPiece)

    private enum TypeKey: String, CodingKey { case type }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: TypeKey.self)
        switch try c.decode(String.self, forKey: .type) {
        case "exercise": self = .exercise(try PlanExercise(from: decoder))
        case "erg": self = .erg(try PlanErgPiece(from: decoder))
        case let other:
            throw DecodingError.dataCorruptedError(forKey: .type, in: c, debugDescription: "Unknown plan item \(other)")
        }
    }

    func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: TypeKey.self)
        switch self {
        case .exercise(let exercise):
            try c.encode("exercise", forKey: .type)
            try exercise.encode(to: encoder)
        case .erg(let piece):
            try c.encode("erg", forKey: .type)
            try piece.encode(to: encoder)
        }
    }

    /// A stored plan, skipping any item this version of the app doesn't know (a newer app may add
    /// kinds), so the practice around it still opens.
    struct LossyList: Decodable, Sendable {
        let items: [PlanItem]

        private struct Skipped: Decodable {}

        init(from decoder: Decoder) throws {
            var c = try decoder.unkeyedContainer()
            var items: [PlanItem] = []
            while !c.isAtEnd {
                if let item = try? c.decode(PlanItem.self) {
                    items.append(item)
                } else if (try? c.decode(Skipped.self)) == nil {
                    // Not even an object: nothing more here can be read safely.
                    break
                }
            }
            self.items = items
        }
    }
}
