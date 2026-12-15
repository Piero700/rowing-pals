//
//  AvailabilityRules.swift
//  Rowing Pals
//

import Foundation

/// Who's available by group (decision 123): the whole week as ticks for each rower, in the four
/// groups, and the picked practice's Available list in the same groups.
enum AvailabilityRules {
    /// One square in the week grid. A practice the rower isn't invited to is left empty.
    enum Cell: Equatable { case available, cant, noAnswer, notInvited }

    struct WeekRow: Identifiable, Equatable {
        let member: ClubMember
        /// One per practice, in the practices' order.
        let cells: [Cell]
        var id: UUID { member.id }
    }

    struct WeekGroup: Identifiable, Equatable {
        let group: RowerGroup
        let rows: [WeekRow]
        /// How many of the group said Available, per practice.
        let canCome: [Int]
        var id: RowerGroup { group }
    }

    struct ListGroup: Identifiable, Equatable {
        let group: RowerGroup
        /// Only those who said Available; the side as detail, none for a cox (the COX pill says it).
        let people: [AnswerListCard.Person]
        /// The group's members invited to the practice ("4 of 5").
        let size: Int
        var id: RowerGroup { group }
    }

    /// Every rower invited to at least one of `practices`, by group; empty groups left out.
    static func weekGroups(members: [ClubMember], practices: [Practice], audiences: [UUID: Set<UUID>],
                           responses: [UUID: [PracticeResponse]]) -> [WeekGroup] {
        let answers = practices.map { practice in
            Dictionary((responses[practice.id] ?? []).map { ($0.userId, $0.answer) }, uniquingKeysWith: { first, _ in first })
        }
        let rows: [WeekRow] = members.compactMap { member in
            let cells: [Cell] = practices.enumerated().map { index, practice in
                guard audiences[practice.id]?.contains(member.id) == true else { return .notInvited }
                switch answers[index][member.id] ?? nil {
                case .going: return .available
                case .cant: return .cant
                case nil: return .noAnswer
                }
            }
            return cells.contains { $0 != .notInvited } ? WeekRow(member: member, cells: cells) : nil
        }
        return RowerGroup.allCases.compactMap { group in
            let inGroup = rows.filter { $0.member.group == group }
            guard !inGroup.isEmpty else { return nil }
            let canCome = practices.indices.map { index in inGroup.filter { $0.cells[index] == .available }.count }
            return WeekGroup(group: group, rows: inGroup, canCome: canCome)
        }
    }

    /// The practice's Available list by group; groups with nobody available left out.
    static func availableGroups(for practice: Practice, members: [ClubMember], audience: Set<UUID>,
                                responses: [PracticeResponse]) -> [ListGroup] {
        let going = Dictionary(responses.filter { $0.practiceId == practice.id && $0.answer == .going }.map { ($0.userId, $0) },
                               uniquingKeysWith: { first, _ in first })
        let invited = members.filter { audience.contains($0.id) }
        return RowerGroup.allCases.compactMap { group in
            let inGroup = invited.filter { $0.group == group }
            let people = inGroup.filter { going[$0.id] != nil }.map { member in
                AnswerListCard.Person(member: member, detail: member.side == .cox ? nil : member.side?.label,
                                      note: going[member.id]?.reason)
            }
            guard !people.isEmpty else { return nil }
            return ListGroup(group: group, people: people, size: inGroup.count)
        }
    }
}
