import { timeText } from "../rules/calendar";
import type { WeekWorkout } from "./buildWeek";

/** A workout set on its own, as in the app's Calendar: its time, "Workout: …", "From your coach". */
export function WorkoutRow({ workout }: { workout: WeekWorkout }) {
  return (
    <div className="week-row">
      <div className="week-row-head">
        <span className="week-time">{workout.startsAt ? timeText(workout.startsAt) : ""}</span>
        <span className="week-title">
          Erg session: {workout.title}
          <span className="week-sub">From your coach</span>
        </span>
      </div>
    </div>
  );
}
