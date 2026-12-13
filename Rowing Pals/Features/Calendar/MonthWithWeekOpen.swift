//
//  MonthWithWeekOpen.swift
//  Rowing Pals
//

import Foundation

/// What the month with one week opened needs from a Calendar (decision 115 for rowers; the coach's
/// phone Calendar since 2026-12-13): the month and its weeks, the open week and picked day, and each
/// day's chips. `RowerMonthCard` and `RowerWeekRow` draw it for either side.
@MainActor
protocol MonthWithWeekOpen: AnyObject, Observable {
    var calendar: Calendar { get }
    var today: Date { get }
    var month: Date { get }
    var weeks: [[Date]] { get }
    var selectedDay: Date { get }
    var openWeekStart: Date { get }
    /// True while the open week isn't this week: the card offers Today.
    var isAwayFromToday: Bool { get }
    func isInMonth(_ day: Date) -> Bool
    /// The day's chips in the open week, races first then by start time.
    func chips(on day: Date) -> [RowerDayChipModel]
    /// How many things are on the day, for VoiceOver.
    func count(on day: Date) -> Int
    /// Opens the week holding `day` and picks it; a day of the month either side moves the month.
    func select(_ day: Date)
    /// The month before or after, opening today's week when it's in it, else the week of the 1st.
    func showMonth(by months: Int)
    func goToToday()
}
