import { VOLUME_TOPS_KM } from "../../tokens";
import { dayMonth, dayMonthLong } from "../dayMonth";

/** The km the bars are drawn against: the first round figure that holds the tallest week. */
export const volumeTopKm = (metres: number): number =>
  VOLUME_TOPS_KM.find((km) => km * 1000 >= metres) ?? Math.ceil(metres / 100_000) * 100;

/** Eight weeks of metres as bars against a km scale: past weeks faint, this week in brand; the first week's date under
 *  the left, "This week" under the right. */
export function VolumeBars({ weeks, weekStarts }: { weeks: readonly number[]; weekStarts: readonly Date[] }) {
  if (weeks.every((m) => m === 0)) return <p className="rc-empty">No erg posts in the last 8 weeks.</p>;
  const top = volumeTopKm(Math.max(...weeks));
  return (
    <div className="rc-volume-chart">
      <div className="rc-volume-scale num" aria-hidden="true">
        {[top, top / 2, 0].map((km) => <span key={km}>{km === top ? `${km} km` : km}</span>)}
      </div>
      <ul className="rc-volume" aria-label="Weekly volume">
        {weeks.map((metres, i) => {
          const start = weekStarts[i];
          const label = `Week of ${start ? dayMonthLong(start) : ""}: ${metres.toLocaleString("en-GB")} metres`;
          return (
            <li key={i} className="rc-volume-slot" role="img" aria-label={label} title={label}>
              <span
                className={i === weeks.length - 1 ? "rc-volume-bar rc-volume-bar-now" : "rc-volume-bar"}
                style={{ height: `${(metres / (top * 1000)) * 100}%` }}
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
