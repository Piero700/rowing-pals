import { dayMonth, dayMonthLong } from "../dayMonth";

/** Eight weeks of metres as bars: past weeks faint, this week in brand; the first week's date under the left, "This
 *  week" under the right. */
export function VolumeBars({ weeks, weekStarts }: { weeks: readonly number[]; weekStarts: readonly Date[] }) {
  if (weeks.every((m) => m === 0)) return <p className="rc-empty">No erg posts in the last 8 weeks.</p>;
  const tallest = Math.max(...weeks, 1);
  return (
    <div>
      <ul className="rc-volume" aria-label="Weekly volume">
        {weeks.map((metres, i) => {
          const start = weekStarts[i];
          const label = `Week of ${start ? dayMonthLong(start) : ""}: ${metres.toLocaleString("en-GB")} metres`;
          return (
            <li key={i} className="rc-volume-slot" role="img" aria-label={label}>
              <span
                className={i === weeks.length - 1 ? "rc-volume-bar rc-volume-bar-now" : "rc-volume-bar"}
                style={{ height: `${(metres / tallest) * 100}%` }}
                data-metres={metres}
              />
            </li>
          );
        })}
      </ul>
      <div className="rc-volume-axis num">
        <span>{weekStarts[0] ? dayMonth(weekStarts[0]) : ""}</span>
        <span>This week</span>
      </div>
    </div>
  );
}
