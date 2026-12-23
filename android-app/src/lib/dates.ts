/** Days are "YYYY-MM-DD" on the local calendar. */
export const isoDay = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

export function dayDate(iso: string): Date {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year, month - 1, day);
}

const startOf = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());
export const daysBetween = (from: Date, to: Date) => Math.round((startOf(to).getTime() - startOf(from).getTime()) / 86_400_000);
const write = (date: Date, options: Intl.DateTimeFormatOptions) => date.toLocaleDateString("en-GB", options).replace(",", "");

export const clock = (date: Date) => `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
/** "Tue 23 Dec" */
export const dayLabel = (date: Date) => write(date, { weekday: "short", day: "numeric", month: "short" });
/** "Tue 23 Dec 2026 at 07:15" */
export const fullMoment = (date: Date) => `${write(date, { weekday: "short", day: "numeric", month: "short", year: "numeric" })} at ${clock(date)}`;

/** "3 min", "5h", "yesterday", "5d", "2w": as on the iPhone. */
export function ago(date: Date, now = new Date()): string {
  const minutes = Math.floor((now.getTime() - date.getTime()) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "yesterday";
  return days < 7 ? `${days}d` : `${Math.floor(days / 7)}w`;
}

/** "today", "yesterday", "Tue", then "Tue 23 Dec". */
export function postedDay(date: Date, now = new Date()): string {
  const days = daysBetween(date, now);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  return days < 7 ? write(date, { weekday: "short" }) : dayLabel(date);
}

/** "23 Dec", or "23 Dec 2026" */
export const shortDate = (iso: string, withYear = false) => write(dayDate(iso), { day: "numeric", month: "short", ...(withYear ? { year: "numeric" } : {}) });
export const monthName = (iso: string) => write(dayDate(iso), { month: "long" });
