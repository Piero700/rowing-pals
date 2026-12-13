import { PB_CHART as C } from "../../tokens";
import { fullDay, gridValues, monthYear, valueText, yDomain, type PBPoint } from "../pbHistory";

const dashed = (d: readonly number[]) => d.join(" ");

/** PB progression: the results that were a PB when set, drawn as a filled line with a dot each, five dashed grid lines
 *  labelled with times (or distances), the first and last month under the ends, and the chosen result ringed with a
 *  dashed line. Click the chart (the nearest result in time) or a dot to choose one. */
export function PBChart(
  { points, selectedId, isDurationBased, onSelect }:
  { points: readonly PBPoint[]; selectedId: string | null; isDurationBased: boolean; onSelect: (id: string) => void },
) {
  const first = points[0]?.date.getTime() ?? 0;
  const last = points[points.length - 1]?.date.getTime() ?? 0;
  const [low, high] = yDomain(points.map((p) => p.value), isDurationBased);
  const x = (t: number) => {
    // One result (or all on one day): the middle of the plot, as the iPhone's fifteen-day padding either side.
    if (first >= last) return (C.left + C.right) / 2;
    return C.left + ((C.right - C.left) * (t - first)) / (last - first);
  };
  const y = (v: number) => C.bottom - ((C.bottom - C.top) * (v - low)) / (high - low);
  const chosen = points.find((p) => p.id === selectedId) ?? points[points.length - 1] ?? null;
  const line = points.map((p, i) => `${i === 0 ? "M" : "L"} ${x(p.date.getTime())} ${y(p.value)}`).join(" ");
  const area = points.length === 0 ? "" :
    `${line} L ${x(last)} ${y(low)} L ${x(first)} ${y(low)} Z`;

  const nearest = (event: React.MouseEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width === 0 || points.length === 0) return;
    const at = ((event.clientX - box.left) / box.width) * C.width;
    let best = points[0];
    for (const p of points) if (Math.abs(x(p.date.getTime()) - at) < Math.abs(x(best.date.getTime()) - at)) best = p;
    onSelect(best.id);
  };

  return (
    <svg className="pb-chart" viewBox={`0 0 ${C.width} ${C.height}`} role="group" aria-label="PB progression chart" onClick={nearest}>
      {gridValues([low, high]).map((v) => (
        <g key={v}>
          <line className="rc-grid" x1={C.left} x2={C.right} y1={y(v)} y2={y(v)} strokeWidth={C.gridLine} strokeDasharray={dashed(C.gridDash)} />
          <text className="rc-axis rc-axis-y" x={C.left - C.labelOffset} y={y(v)} dominantBaseline="middle">{valueText(v, isDurationBased)}</text>
        </g>
      ))}
      {points.length > 0 && (
        <>
          <text className="rc-axis rc-axis-start" x={C.left} y={C.bottom + C.axisLabelDrop}>{monthYear(points[0].date)}</text>
          <text className="rc-axis rc-axis-end" x={C.right} y={C.bottom + C.axisLabelDrop}>{monthYear(points[points.length - 1].date)}</text>
          <path className="pb-area" d={area} />
          <path className="pb-line" d={line} strokeWidth={C.line} />
        </>
      )}
      {chosen && <line className="pb-chosen" x1={x(chosen.date.getTime())} x2={x(chosen.date.getTime())} y1={C.top} y2={C.bottom} strokeWidth={C.gridLine} strokeDasharray={dashed(C.chosenDash)} />}
      {points.map((p) => {
        const on = p.id === chosen?.id;
        return (
          <g key={p.id} role="button" tabIndex={0} aria-label={`${fullDay(p.date)}, ${valueText(p.value, isDurationBased)}`} aria-pressed={on}
            onClick={(e) => { e.stopPropagation(); onSelect(p.id); }}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(p.id); } }}>
            <circle className="rc-effort-hit" cx={x(p.date.getTime())} cy={y(p.value)} r={C.dotLatest * C.hitScale} />
            <circle className={on ? "pb-dot pb-dot-on" : "pb-dot"} cx={x(p.date.getTime())} cy={y(p.value)} r={on ? C.dotLatest : C.dot} />
          </g>
        );
      })}
    </svg>
  );
}
