import { useState } from "react";
import { EFFORT_CHART as C } from "../../tokens";
import { dayMonth } from "../dayMonth";

const dashed = (d: readonly number[]) => d.join(" ");

/** Average effort per session, week by week for eight weeks: the 0-10 scale up the side with dashed grid lines, the
 *  weeks along the bottom, a filled line with a dot for every week that has ratings, and the four-week average as a
 *  labelled dashed line. Pick a week (click the chart or a dot, or Tab to a dot) to read it; the latest rated week is
 *  chosen to start. Red when the engine flags elevated effort, brand otherwise. */
export function EffortTrendChart(
  { weeks, weekStarts, average, isElevated }:
  { weeks: readonly (number | null)[]; weekStarts: readonly Date[]; average: number | null; isElevated: boolean },
) {
  const [picked, setPicked] = useState<number | null>(null);
  const count = weeks.length;
  const x = (i: number) => (count < 2 ? (C.left + C.right) / 2 : C.left + ((C.right - C.left) * i) / (count - 1));
  const y = (v: number) => C.bottom - ((C.bottom - C.top) * v) / C.max;
  const rated = weeks.flatMap((effort, i) => (effort === null ? [] : [{ i, effort }]));
  const latestRated = rated.length > 0 ? rated[rated.length - 1].i : null;
  const chosen = picked ?? latestRated;
  const tone = isElevated ? "rc-effort-elevated" : "rc-effort-normal";
  const labelled = Array.from({ length: Math.floor((count - 1) / C.labelEvery) + 1 }, (_, k) => count - 1 - k * C.labelEvery).reverse();
  const weekName = (i: number) => (i === count - 1 ? "This week" : `Week of ${dayMonth(weekStarts[i])}`);
  const readOut = (i: number) => weeks[i] === null ? "no ratings" : `${(weeks[i] as number).toFixed(1)} out of 10`;

  const select = (event: React.MouseEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width === 0 || count === 0) return;
    const at = ((event.clientX - box.left) / box.width) * C.width;
    let nearest = 0;
    for (let i = 1; i < count; i++) if (Math.abs(x(i) - at) < Math.abs(x(nearest) - at)) nearest = i;
    setPicked(nearest);
  };

  const gridValues = Array.from({ length: C.max / C.gridStep + 1 }, (_, k) => k * C.gridStep);
  const area = rated.length === 0 ? "" :
    `M ${x(rated[0].i)} ${y(0)} ` + rated.map((r) => `L ${x(r.i)} ${y(r.effort)}`).join(" ") + ` L ${x(rated[rated.length - 1].i)} ${y(0)} Z`;
  const line = rated.map((r, k) => `${k === 0 ? "M" : "L"} ${x(r.i)} ${y(r.effort)}`).join(" ");

  return (
    <div className={`rc-effort ${tone}`}>
      <p className="rc-meta">Effort · 1 easy to 10 all-out</p>
      <svg className="rc-effort-chart" viewBox={`0 0 ${C.width} ${C.height}`} role="group" aria-label="Effort trend, 8 weeks" onClick={select}>
        {gridValues.map((v) => (
          <g key={v}>
            <line className="rc-grid" x1={C.left} x2={C.right} y1={y(v)} y2={y(v)} strokeWidth={C.gridLine} strokeDasharray={dashed(C.gridDash)} />
            <text className="rc-axis rc-axis-y" x={C.left - C.labelOffset} y={y(v)} dominantBaseline="middle">{v}</text>
          </g>
        ))}
        {labelled.map((i) => (
          <text key={i} className={`rc-axis ${i === count - 1 ? "rc-axis-end" : i === 0 ? "rc-axis-start" : "rc-axis-mid"}`}
            x={x(i)} y={C.bottom + C.axisLabelDrop}>{i === count - 1 ? "This week" : dayMonth(weekStarts[i])}</text>
        ))}
        {area && <path className="rc-effort-area" d={area} />}
        {line && <path className="rc-effort-line" d={line} strokeWidth={C.line} />}
        {average !== null && (
          <g>
            <line className="rc-effort-average" x1={C.left} x2={C.right} y1={y(average)} y2={y(average)} strokeWidth={C.averageLine} strokeDasharray={dashed(C.weeklyDash)} />
            <text className="rc-axis rc-axis-start" x={C.left + C.labelOffset} dominantBaseline={average > C.averageLabelBelowAbove ? "hanging" : "auto"}
              y={average > C.averageLabelBelowAbove ? y(average) + C.averageLabelGap : y(average) - C.averageLabelGap}>
              {`4-week avg ${average.toFixed(1)}`}
            </text>
          </g>
        )}
        {chosen !== null && <line className="rc-effort-chosen" x1={x(chosen)} x2={x(chosen)} y1={C.top} y2={C.bottom} strokeWidth={C.gridLine} strokeDasharray={dashed(C.chosenDash)} />}
        {rated.map((r) => {
          const isChosen = r.i === chosen;
          const radius = isChosen ? C.dotLatest : C.dot;
          return (
            <g key={r.i} role="button" tabIndex={0} aria-label={`${weekName(r.i)}: ${readOut(r.i)}`} aria-pressed={isChosen}
              onClick={(e) => { e.stopPropagation(); setPicked(r.i); }}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setPicked(r.i); } }}>
              <circle className="rc-effort-hit" cx={x(r.i)} cy={y(r.effort)} r={radius * C.hitScale} />
              <circle className={isChosen ? "rc-effort-dot rc-effort-dot-on" : "rc-effort-dot"} cx={x(r.i)} cy={y(r.effort)} r={radius} />
            </g>
          );
        })}
      </svg>
      {chosen !== null && (
        <div className="rc-effort-panel">
          <div>
            <div className="rc-effort-week">{weekName(chosen)}</div>
            <div className="rc-meta">Average effort per erg post</div>
          </div>
          <div className={weeks[chosen] === null ? "rc-effort-value rc-faint" : "rc-effort-value"}>
            {weeks[chosen] === null ? "No ratings" : `${(weeks[chosen] as number).toFixed(1)} / 10`}
          </div>
        </div>
      )}
      <p className="rc-meta rc-centre">Click the chart to see each week.</p>
    </div>
  );
}
