//
//  RowerGroupTests.swift
//  Rowing PalsTests
//

import Foundation
import Testing
@testable import Rowing_Pals

/// Who's available groups rowers by gender and level (decision 123).
struct RowerGroupTests {
    @Test func groupsFromGenderAndCategory() {
        #expect(RowerGroup.of(gender: .male, category: .senior) == .seniorMen)
        #expect(RowerGroup.of(gender: .female, category: .senior) == .seniorWomen)
        #expect(RowerGroup.of(gender: .male, category: .novice) == .noviceMen)
        #expect(RowerGroup.of(gender: .female, category: .novice) == .noviceWomen)
    }

    @Test func missingGenderIsNotSet() {
        #expect(RowerGroup.of(gender: nil, category: .senior) == .notSet)
    }

    @Test func missingCategoryIsNovice() {
        #expect(RowerGroup.of(gender: .female, category: nil) == .noviceWomen)
    }

    @Test func orderAndLabels() {
        #expect(RowerGroup.allCases.map(\.label) == ["Senior men", "Senior women", "Novice men", "Novice women", "Not set"])
    }

    @Test func decodesWithoutGenderAndCategory() throws {
        let id = UUID()
        let bare = try JSONDecoder().decode(ClubMember.self, from: Data(#"{"id":"\#(id)","display_name":"Kate"}"#.utf8))
        #expect(bare.gender == nil)
        #expect(bare.group == .notSet)

        let full = try JSONDecoder().decode(ClubMember.self, from: Data(
            #"{"id":"\#(id)","display_name":"Kate","gender":"F","category":"senior","side":"cox"}"#.utf8))
        #expect(full.group == .seniorWomen)
        #expect(full.side == .cox)
    }
}
