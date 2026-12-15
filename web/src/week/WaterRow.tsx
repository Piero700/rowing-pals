import { timeText } from "../rules/calendar";
import type { WeekWater } from "./buildWeek";

/** A water session, as in the app's Calendar: start and end, title, your boat and seat, and a Water chip. */
export function WaterRow({ water }: { water: WeekWater }) {
  const seated = water.detail.startsWith("You’re");
  return (
    <div className="week-row">
      <div className="week-row-head">
        <span className="week-time week-times">
          {timeText(water.startsAt)}
          <span className="week-sub">{timeText(water.endsAt)}</span>
        </span>
        <span className="week-title week-grow">
          {water.title}
          <span className={seated ? "week-sub week-sub-brand" : "week-sub"}>{water.detail}</span>
          {water.others && <span className="week-sub">{water.others}</span>}
        </span>
        <span className="week-chip">Water</span>
      </div>
    </div>
  );
}
