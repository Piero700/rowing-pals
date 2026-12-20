import { dayName } from "./goData";

/** "Sat 23 Jan", or "Sat 23 Jan – Sun 24 Jan" for a race over more than a day. */
export const eventDates = (firstDay: string, lastDay: string): string =>
  firstDay === lastDay ? dayName(firstDay) : `${dayName(firstDay)} – ${dayName(lastDay)}`;
