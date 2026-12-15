//
//  AvailabilityRulesTests.swift
//  Rowing PalsTests
//

import Foundation
import Testing
@testable import Rowing_Pals

/// Who's available by group (decision 123): the week grid and the Available-only list.
@MainActor
struct AvailabilityRulesTests {
    private static let start = Date(timeIntervalSince1970: 1_797_000_000)

    private static func practice(_ hours: Double) -> Practice {
        let begin = start.addingTimeInterval(hours * 3600)
        return Practice(id: UUID(), clubId: UUID(), seriesId: nil, startsAt: begin,
                        endsAt: begin.addingTimeInterval(5400), title: "Water", place: "Boathouse",
                        cancelled: false, squadIds: [])
    }

    private static func member(_ name: String, _ gender: RowerGender?, _ category: RowerCategory,
                               side: RowingSide? = .bow) -> ClubMember {
        ClubMember(id: UUID(), displayName: name, side: side, gender: gender, category: category)
    }

    private static func answer(_ practice: Practice, _ member: ClubMember, _ answer: PracticeAnswer?) -> PracticeResponse {
        PracticeResponse(practiceId: practice.id, userId: member.id, answer: answer, reason: nil, checkedInAt: nil)
    }

    // Three practices; Tom and Ben senior men, Alice senior woman, Leo novice man.
    private let p = [Self.practice(0), Self.practice(10), Self.practice(30)]
    private let tom = Self.member("Tom Ashworth", .male, .senior)
    private let ben = Self.member("Ben Carter", .male, .senior)
    private let alice = Self.member("Alice Whitfield", .female, .senior, side: .stroke)
    private let kate = Self.member("Kate Simmons", .female, .senior, side: .cox)
    private let leo = Self.member("Leo Park", .male, .novice)

    private func everyoneEverywhere(_ members: [ClubMember]) -> [UUID: Set<UUID>] {
        Dictionary(uniqueKeysWithValues: p.map { ($0.id, Set(members.map(\.id))) })
    }

    private func responses(_ list: [PracticeResponse]) -> [UUID: [PracticeResponse]] {
        Dictionary(grouping: list, by: \.practiceId)
    }

    @Test func groupsInOrderWithRows() {
        let members = [leo, alice, tom]
        let groups = AvailabilityRules.weekGroups(members: members, practices: p,
                                                  audiences: everyoneEverywhere(members), responses: [:])
        #expect(groups.map(\.group) == [.seniorMen, .seniorWomen, .noviceMen])
        #expect(groups.allSatisfy { $0.rows.allSatisfy { $0.cells.count == 3 } })
    }

    @Test func cellsFromAnswers() {
        let members = [tom]
        let groups = AvailabilityRules.weekGroups(
            members: members, practices: p, audiences: everyoneEverywhere(members),
            responses: responses([Self.answer(p[0], tom, .going), Self.answer(p[1], tom, .cant)]))
        #expect(groups[0].rows[0].cells == [.available, .cant, .noAnswer])
    }

    @Test func notInvitedCellIsEmpty() {
        var audiences = everyoneEverywhere([tom, ben])
        audiences[p[1].id] = [tom.id]
        let groups = AvailabilityRules.weekGroups(
            members: [tom, ben], practices: p, audiences: audiences,
            responses: responses([Self.answer(p[1], tom, .going), Self.answer(p[1], ben, .going)]))
        let benRow = groups[0].rows.first { $0.member.id == ben.id }
        #expect(benRow?.cells[1] == .notInvited)
        #expect(groups[0].canCome[1] == 1)
    }

    @Test func canComeCountsAvailablePerPractice() {
        let members = [tom, ben]
        let groups = AvailabilityRules.weekGroups(
            members: members, practices: p, audiences: everyoneEverywhere(members),
            responses: responses([Self.answer(p[0], tom, .going), Self.answer(p[0], ben, .going),
                                  Self.answer(p[2], ben, .going), Self.answer(p[1], tom, .cant)]))
        #expect(groups[0].canCome == [2, 0, 1])
    }

    @Test func memberInNoAudienceHasNoRow() {
        let groups = AvailabilityRules.weekGroups(members: [tom, ben], practices: p,
                                                  audiences: everyoneEverywhere([tom]), responses: [:])
        #expect(groups[0].rows.map(\.member.id) == [tom.id])
    }

    @Test func groupWithNoRowsOmitted() {
        let groups = AvailabilityRules.weekGroups(members: [tom, leo], practices: p,
                                                  audiences: everyoneEverywhere([tom]), responses: [:])
        #expect(groups.map(\.group) == [.seniorMen])
    }

    @Test func noPracticesNoGroups() {
        #expect(AvailabilityRules.weekGroups(members: [tom], practices: [], audiences: [:], responses: [:]).isEmpty)
    }

    @Test func answerOutsideAudienceIgnored() {
        let audiences = everyoneEverywhere([tom])
        let list = responses([Self.answer(p[0], ben, .going)])
        let groups = AvailabilityRules.weekGroups(members: [tom, ben], practices: p, audiences: audiences, responses: list)
        #expect(groups[0].canCome[0] == 0)
        let available = AvailabilityRules.availableGroups(for: p[0], members: [tom, ben],
                                                          audience: [tom.id], responses: list[p[0].id] ?? [])
        #expect(available.isEmpty)
    }

    @Test func availableOnlyByGroup() {
        let members = [tom, ben, alice, leo]
        let list = [Self.answer(p[0], tom, .going), Self.answer(p[0], ben, .cant), Self.answer(p[0], alice, .going)]
        let groups = AvailabilityRules.availableGroups(for: p[0], members: members,
                                                       audience: Set(members.map(\.id)), responses: list)
        #expect(groups.map(\.group) == [.seniorMen, .seniorWomen])
        #expect(groups[0].people.map(\.member.id) == [tom.id])
        #expect(groups[0].size == 2)
    }

    @Test func coxHasNoSideDetail() {
        let members = [alice, kate]
        let list = [Self.answer(p[0], alice, .going), Self.answer(p[0], kate, .going)]
        let groups = AvailabilityRules.availableGroups(for: p[0], members: members,
                                                       audience: Set(members.map(\.id)), responses: list)
        #expect(groups[0].people.map(\.detail) == ["Stroke side", nil])
    }

    @Test func aNoteShowsWithWhoCanCome() {
        let list = [PracticeResponse(practiceId: p[0].id, userId: alice.id, answer: .going, reason: "First hour", checkedInAt: nil)]
        let groups = AvailabilityRules.availableGroups(for: p[0], members: [alice], audience: [alice.id], responses: list)
        #expect(groups[0].people.map(\.note) == ["First hour"])
    }
}
