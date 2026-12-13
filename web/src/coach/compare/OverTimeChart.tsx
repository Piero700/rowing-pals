import { dayLabel } from "../rules/calendarRules";
import { OVER_TIME_CHART as C } from "../tokens";
import type { OverTimeLine } from "./compareModel";
import { useSvgScale } from "./useSvgScale";

const dashed = (d: readonly number[]) => d.join(" ");

/** "7:05" from seconds. */
const clock = (seconds: number): string => {
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
};

/** The names at the lines' ends, nudged apart so none sits on another. */
function nameRows(ends: { id: string; y: number }[], spacing: number): Map<string, number> {
  const sorted = [...ends].sort((a, b) => a.y - b.y);
  const placed = new Map<string, number>();
  let last = -Infinity;
  for (const e of sorted) {
    const y = Math.max(e.y, last + spacing);
    placed.set(e.id, y);
    last = y;
  }
  return placed;
}

/**
 * Over time: the ticked rowers' predicted 2k across the period, one line each in their group's colour, with each
 * rower's name at the end of their line (never a legend by colour alone). Faster is higher. Every point is named and
 * reachable from the keyboard.
 */
export function OverTimeChart({ lines, days, pending = false }: { lines: readonly OverTimeLine[]; days: readonly Date[]; pending?: boolean }) {
  const { ref, scale } = useSvgScale(C.width);
  const font = { fontSize: C.fontPx * scale };
  const drawn = lines.filter((l) => l.points.length > 0);
  const missing = lines.filter((l) => l.points.length === 0);
  const all = drawn.flatMap((l) => l.points.map((p) => p.seconds));
  let low = Math.min(...all);
  let high = Math.max(...all);
  if (!(high > low)) { low -= C.minSpanSeconds; high += C.minSpanSeconds; }
  const pad = (high - low) * C.pad;
  low -= pad;
  high += pad;
  const first = days[0]?.getTime() ?? 0;
  const last = days[days.length - 1]?.getTime() ?? 0;
  const x = (t: number) => (last > first ? C.left + ((C.right - C.left) * (t - first)) / (last - first) : (C.left + C.right) / 2);
  // Faster (fewer seconds) is higher.
  const y = (s: number) => C.top + ((C.bottom - C.top) * (s - low)) / (high - low);
  const grid = Array.from({ length: C.gridLines + 1 }, (_, i) => low + ((high - low) * i) / C.gridLines);
  // Two rowers with one first name are told apart by their whole names.
  const label = (l: OverTimeLine) => (drawn.filter((o) => o.firstName === l.firstName).length > 1 ? l.name : l.firstName);
  const ends = nameRows(drawn.map((l) => ({ id: l.id, y: y(l.points[l.points.length - 1].seconds) })), C.nameSpacing * scale);

  return (
    <section className="cmp-card cmp-section" aria-labelledby="cmp-over-time-title">
      <div className="cmp-section-head">
        <h2 className="cmp-section-title" id="cmp-over-time-title">Over time · predicted 2k</h2>
      </div>
      {pending ? (
        <p className="cal-note" aria-busy="true">Working out predictions…</p>
      ) : lines.length === 0 ? (
        <p className="cal-note">Tick rowers in the table to see their predicted 2k across the period.</p>
      ) : drawn.length === 0 ? (
        <p className="cal-note">None of the ticked rowers has a prediction in this period.</p>
      ) : (
        <svg ref={ref} className="cmp-chart" viewBox={`0 0 ${C.width} ${C.height}`} role="group" aria-label="Predicted 2k over time">
          {grid.map((s) => (
            <g key={s}>
              <line className="rc-grid" x1={C.left} x2={C.right} y1={y(s)} y2={y(s)} strokeWidth={C.gridLine} strokeDasharray={dashed(C.gridDash)} />
              <text className="rc-axis rc-axis-y" style={font} x={C.left - C.labelOffset} y={y(s)} dominantBaseline="middle">{clock(s)}</text>
            </g>
          ))}
          {days.length > 0 && (
            <>
              <text className="rc-axis" style={font} x={C.left} y={C.bottom + C.axisLabelDrop}>{dayLabel(days[0])}</text>
              <text className="rc-axis" style={font} x={C.right} y={C.bottom + C.axisLabelDrop} textAnchor="end">{dayLabel(days[days.length - 1])}</text>
            </>
          )}
          {drawn.map((l) => {
            const path = l.points.map((p, i) => `${i === 0 ? "M" : "L"} ${x(p.day.getTime())} ${y(p.seconds)}`).join(" ");
            const end = l.points[l.points.length - 1];
            return (
              <g key={l.id} className={`cmp-line-group cmp-group-${l.group}`}>
                <path className="cmp-line" d={path} strokeWidth={C.line} />
                {l.points.map((p) => (
                  <g key={p.day.getTime()} role="img" tabIndex={0} aria-label={`${l.name}, ${dayLabel(p.day)}, ${clock(p.seconds)}`} className="cmp-line-point">
                    <circle className="cmp-hit" cx={x(p.day.getTime())} cy={y(p.seconds)} r={(C.hitPx / 2) * scale} />
                    <circle className="cmp-line-dot" cx={x(p.day.getTime())} cy={y(p.seconds)} r={C.dot} />
                  </g>
                ))}
                <text className="cmp-line-name" style={font} data-testid={`line-end-${l.id}`} x={x(end.day.getTime()) + C.nameGap} y={ends.get(l.id)} dominantBaseline="middle">
                  {`${label(l)} ${clock(end.seconds)}`}
                </text>
              </g>
            );
          })}
        </svg>
      )}
      {!pending && missing.length > 0 && drawn.length > 0 && (
        <p className="cal-note">{`No prediction in this period: ${missing.map((l) => l.name).join(", ")}.`}</p>
      )}
    </section>
  );
}
