import { dayText } from "../rules/calendarRules";

const KEY = "rp.coach.hintDays";
/** Helper text shows for the first 7 distinct days of use, as the iPhone app's does. */
const DAYS_SHOWN = 7;

function read(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((d): d is string => typeof d === "string") : [];
  } catch {
    return [];
  }
}

/** Records today (the viewer's local day) once and says whether helper text is still on: true while 7 or fewer distinct
 * days are recorded. Storage that throws (private mode) leaves it on. */
export function hintsVisible(today: Date): boolean {
  const day = dayText(today);
  const days = read();
  if (!days.includes(day) && days.length <= DAYS_SHOWN) {
    days.push(day);
    try {
      localStorage.setItem(KEY, JSON.stringify(days));
    } catch {
      return true;
    }
  }
  return days.length <= DAYS_SHOWN;
}
