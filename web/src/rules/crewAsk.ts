// Asking for a crew (decision 131): the words, as the iPhone's CrewRequestRules and the alert (send-push) have them.
import { timeText } from "./calendar";

const BOATS: Record<string, string> = {
  "1x": "a single", "2x": "a double", "2-": "a pair", "4-": "a coxless 4", "4+": "a coxed 4", "4x": "a quad", "4x+": "a coxed quad", "8+": "an 8",
};

/** "an 8", "a coxed 4". */
export const boatPhrase = (type: string): string => BOATS[type] ?? "a boat";

const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

/** "today", "tomorrow" or "on Sat 19 Dec". */
export function dayPhrase(date: Date, now: Date): string {
  if (sameDay(date, now)) return "today";
  if (sameDay(date, new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1))) return "tomorrow";
  const part = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", o).format(date);
  return `on ${part({ weekday: "short" })} ${date.getDate()} ${part({ month: "short" })}`;
}

/** "We want to send out an 8 tomorrow at 06:00. Are you available?" */
export const crewQuestion = (type: string, startsAt: Date, now: Date): string =>
  `We want to send out ${boatPhrase(type)} ${dayPhrase(startsAt, now)} at ${timeText(startsAt)}. Are you available?`;
