//
//  NotificationSettings.swift
//  Rowing Pals
//

import Foundation

/// Mirrors `notification_settings` (docs/migrations/2026-09-26-notifications.sql): which
/// alerts a rower wants. A rower with no row gets `defaults(for:)`, the same values as the
/// table's column defaults. Quiet hours were removed (decision 36); their columns are unused.
nonisolated struct NotificationSettings: Codable, Equatable {
    let userId: UUID
    /// Someone comments on your post, or on a post you've commented on.
    var comments: Bool
    /// You, or someone you follow, sets a new personal best.
    var personalBests: Bool
    /// A clubmate posts.
    var clubActivity: Bool
    /// The reminder on the day of a workout a coach set for you (decisions 36, 131).
    var newWorkouts: Bool
    /// Two hours before a practice you're going to, and the weekly "which sessions can you make" (decisions 68, 131).
    var practiceReminders: Bool
    /// Monday: your place on last week's metres board moved (decision 89).
    var rankChanges: Bool

    static func defaults(for userId: UUID) -> NotificationSettings {
        NotificationSettings(userId: userId, comments: true, personalBests: true, clubActivity: false, newWorkouts: true)
    }

    init(userId: UUID, comments: Bool, personalBests: Bool, clubActivity: Bool, newWorkouts: Bool, practiceReminders: Bool = true,
         rankChanges: Bool = true) {
        self.userId = userId
        self.comments = comments
        self.personalBests = personalBests
        self.clubActivity = clubActivity
        self.newWorkouts = newWorkouts
        self.practiceReminders = practiceReminders
        self.rankChanges = rankChanges
    }

    enum CodingKeys: String, CodingKey {
        case userId = "user_id"
        case comments
        case personalBests = "personal_bests"
        case clubActivity = "club_activity"
        case newWorkouts = "new_workouts"
        case practiceReminders = "practice_reminders"
        case rankChanges = "rank_changes"
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        userId = try c.decode(UUID.self, forKey: .userId)
        comments = try c.decode(Bool.self, forKey: .comments)
        personalBests = try c.decode(Bool.self, forKey: .personalBests)
        clubActivity = try c.decode(Bool.self, forKey: .clubActivity)
        // Absent before the coaching migration's Phase 2 section has run.
        newWorkouts = try c.decodeIfPresent(Bool.self, forKey: .newWorkouts) ?? true
        // Absent before docs/migrations/2026-10-16-calendar.sql has run.
        practiceReminders = try c.decodeIfPresent(Bool.self, forKey: .practiceReminders) ?? true
        // Absent before docs/migrations/2026-10-18-rank-change-alerts.sql has run.
        rankChanges = try c.decodeIfPresent(Bool.self, forKey: .rankChanges) ?? true
    }
}
