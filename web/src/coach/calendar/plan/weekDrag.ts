// How the week's cards and days look while a session is dragged to another day (decision 133).
import { dayText } from "../../rules/calendarRules";

export interface WeekDrag {
  /** The session being dragged and the day it would go to ("YYYY-MM-DD"). */
  id: string | null;
  over: string | null;
  canMove: (id: string) => boolean;
}

export const NO_DRAG: WeekDrag = { id: null, over: null, canMove: () => false };

export const dragClass = (drag: WeekDrag, id: string): string => (drag.id === id ? "wk-dragged" : drag.canMove(id) ? "wk-movable" : "");
export const dropClass = (drag: WeekDrag, day: Date): string => (drag.over === dayText(day) ? "wk-drop" : "");
