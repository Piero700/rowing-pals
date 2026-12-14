import { Link } from "react-router-dom";
import { links } from "../calendar/calendarLinks";
import type { CoachWorkout } from "../rules/calendarTypes";
import { isTestDay, whenText } from "../rules/workoutRules";

export interface WorkoutItem {
  workout: CoachWorkout;
  audienceText: string;
  done: number;
  total: number;
}

/** One set workout on the Workouts page (WorkoutCard): when, its zone or "Test", the title, who it's for and how many have
 * done it, with a bar that turns green when everyone has. Today's has Open notepad under it (decision 96). Delete is a red
 * button on the card, as the app's swipe. */
export function WorkoutCard({
  item, isToday, selected, onDelete, disabled,
}: { item: WorkoutItem; isToday: boolean; selected: boolean; onDelete: () => void; disabled: boolean }) {
  const { workout, done, total } = item;
  const fraction = total > 0 ? done / total : 0;
  return (
    <div className={`wk-card${selected ? " wk-card-open" : ""}`}>
      <Link className="wk-card-link" to={links.workout(workout.id)}>
        <span className="wk-card-row">
          <span className={`wk-when num${isToday ? " wk-when-today" : ""}`}>{whenText(workout)}</span>
          <span className="wk-chip">{isTestDay(workout) ? "Test" : (workout.zone ?? "UT2")}</span>
        </span>
        <span className="wk-card-title num">{workout.title}</span>
        <span className="wk-card-sub">{item.audienceText}</span>
        <span className="wk-card-row">
          <span className="wk-card-sub">Completed</span>
          <span className="wk-done num">{`${done} of ${total}`}</span>
        </span>
        <span className="wk-bar" aria-hidden="true">
          <span className={`wk-bar-fill${total > 0 && done === total ? " wk-bar-full" : ""}`} style={{ width: `${Math.round(fraction * 100)}%` }} />
        </span>
      </Link>
      <div className="wk-card-actions">
        {isToday && <Link className="wk-notepad" to={links.notepad(workout.id)}>Open notepad</Link>}
        <button type="button" className="bt-delete" aria-label={`Delete ${workout.title}`} disabled={disabled} onClick={onDelete}>Delete</button>
      </div>
    </div>
  );
}
