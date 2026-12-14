// Which view the coach's Calendar opens on, kept on this device.
export type CalendarView = "week" | "month";

const KEY = "rp.coach.calendarView";

export function readCalendarView(): CalendarView {
  try {
    return localStorage.getItem(KEY) === "month" ? "month" : "week";
  } catch {
    return "week";
  }
}

export function storeCalendarView(view: CalendarView): void {
  try {
    localStorage.setItem(KEY, view);
  } catch {
    // Storage may be blocked; the choice then lasts only for this visit.
  }
}
