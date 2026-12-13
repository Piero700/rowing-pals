//
//  DeclaredBestEnteredByTests.swift
//  Rowing PalsTests
//

import Foundation
import Testing
@testable import Rowing_Pals

/// Your bests shows "Entered by your coach" on a best the coach typed in from the web
/// (coach web app spec 2.17). `entered_by` is set only by the database.
struct DeclaredBestEnteredByTests {
    private func decode(_ extra: String) throws -> DeclaredBest {
        let json = """
        {"id":"\(UUID().uuidString)","distance_m":2000,"time_ms":400000,"set_on":"2026-12-14",
         "user_id":"\(UUID().uuidString)"\(extra)}
        """
        return try JSONDecoder().decode(DeclaredBest.self, from: Data(json.utf8))
    }

    @Test func enteredByCoachShowsLine() throws {
        let coachId = UUID().uuidString
        let entered = try decode(",\"entered_by\":\"\(coachId)\"")
        let rows = BestRow.rows(from: [entered])
        #expect(rows[0].enteredByNote == "Entered by your coach")

        let own = try decode(",\"entered_by\":null")
        #expect(BestRow.rows(from: [own])[0].enteredByNote == nil)
        // A response from before the column exists still decodes.
        let old = try decode("")
        #expect(old.enteredBy == nil)
        #expect(BestRow.rows(from: [old])[0].enteredByNote == nil)
    }

    @Test func changingACoachBestDropsTheLine() throws {
        let entered = try decode(",\"entered_by\":\"\(UUID().uuidString)\"")
        var row = BestRow.rows(from: [entered])[0]
        row.timeText = "630"
        #expect(row.enteredByNote == nil)
    }

    @Test func enteredByIsNeverSent() throws {
        let entered = try decode(",\"entered_by\":\"\(UUID().uuidString)\"")
        let data = try JSONEncoder().encode(entered)
        let object = try #require(try JSONSerialization.jsonObject(with: data) as? [String: Any])
        #expect(object["entered_by"] == nil)
    }
}
