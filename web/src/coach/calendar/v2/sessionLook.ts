import type { CalIconName } from "../CalIcons";
import type { AgendaSession } from "./weekAgenda";

/** Each kind's icon and name, on the board and in the day list. */
export const LOOK: Record<AgendaSession["look"], { icon: CalIconName; name: string }> = {
  session: { icon: "stopwatch", name: "Session" }, erg: { icon: "stopwatch", name: "Erg session" }, gym: { icon: "dumbbell", name: "Gym session" },
  outing: { icon: "water", name: "Outing" }, race: { icon: "flag", name: "Race" }, event: { icon: "calendar", name: "Event" },
};
