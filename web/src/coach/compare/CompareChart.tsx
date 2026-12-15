import { GROUP_NAMES, ROWER_GROUPS } from "../rules/rowerGroup";
import { COMPARE_CHART as C, NEEDS } from "../tokens";
import { MEASURES, MEASURE_ORDER, PREDICTED, charted, domain, leftOffText, measureText, measureValue, type CompareRow, type Measure } from "./compareModel";
import { QUADRANT_NAMES } from "./compareRules";
import { useSvgScale } from "./useSvgScale";

const dashed = (d: readonly number[]) => d.join(" ");

function Choices({ label, value, other, onPick }: { label: string; value: Measure; other: Measure; onPick: (m: Measure) => void }) {
  return (
    <div className="cmp-choices" role="group" aria-label={label}>
      <span className="cmp-choices-label">{label}</span>
      {MEASURE_ORDER.map((m) => (
        <button key={m} type="button" className="cmp-pill" aria-pressed={m === value} disabled={m === other} onClick={() => onPick(m)}>
          {MEASURES[m].label}
        </button>
      ))}
    </div>
  );
}

/**
 * Any two measures against each other, one dot per rower in their group's colour with their first name beside it (the
 * V3 board). Tapping a dot ticks the rower; ticked dots are larger and ringed. The four corners are named only for
 * attendance against Getting faster (either way round), split on the lines Needs doing and the table use. Every dot's
 * tap target and the text keep their size on screen however big the chart is drawn.
 */
export function CompareChart(
  { rows, x, y, onX, onY, ticked, onTick, pending }:
  {
    rows: readonly CompareRow[]; x: Measure; y: Measure; onX: (m: Measure) => void; onY: (m: Measure) => void;
    ticked: ReadonlySet<string>; onTick: (id: string) => void; pending: boolean;
  },
) {
  const { ref, scale } = useSvgScale(C.width);
  const waiting = pending && (PREDICTED.has(x) || PREDICTED.has(y));
  const dots = waiting ? [] : charted(rows, x, y);
  const [x0, x1] = domain(x, dots.map((r) => measureValue(r, x) as number));
  const [y0, y1] = domain(y, dots.map((r) => measureValue(r, y) as number));
  const spanX = C.right - C.left;
  const spanY = C.bottom - C.top;
  const band = (t: number) => Math.min(1 - C.band, Math.max(C.band, t));
  const px = (v: number) => C.left + spanX * band((v - x0) / (x1 - x0));
  const py = (v: number) => C.bottom - spanY * band((v - y0) / (y1 - y0));
  const lineX = (v: number) => C.left + (spanX * (v - x0)) / (x1 - x0);
  const lineY = (v: number) => C.bottom - (spanY * (v - y0)) / (y1 - y0);
  const quadrants = (x === "attendance" && y === "improved") || (x === "improved" && y === "attendance");
  // The corners as drawn: attendance and getting faster both grow away from the origin, whichever axis holds which.
  const corners = { lowLow: QUADRANT_NAMES.push, highHigh: QUADRANT_NAMES.comingFaster,
    highXLowY: x === "attendance" ? QUADRANT_NAMES.comingNotFaster : QUADRANT_NAMES.fasterMissing,
    lowXHighY: x === "attendance" ? QUADRANT_NAMES.fasterMissing : QUADRANT_NAMES.comingNotFaster };
  const attendanceLine = NEEDS.attendanceBelow * 100;
  const fasterLine = -NEEDS.fasterBy;
  const groups = ROWER_GROUPS.filter((g) => g !== "notSet" && rows.some((r) => r.group === g));
  const font = { fontSize: C.fontPx * scale };
  const left = waiting ? null : leftOffText(rows, x, y);

  return (
    <section className="cmp-card cmp-section" aria-labelledby="cmp-chart-title">
      <div className="cmp-section-head">
        <h2 className="cmp-section-title" id="cmp-chart-title">Compare chart · one dot per rower</h2>
        <Choices label="Across" value={x} other={y} onPick={onX} />
        <Choices label="Up" value={y} other={x} onPick={onY} />
      </div>
      {waiting ? (
        <p className="cal-note" aria-busy="true">Working out predictions…</p>
      ) : dots.length === 0 ? (
        <p className="cal-note">Nobody here has both of these yet.</p>
      ) : (
        <svg ref={ref} className="cmp-chart" viewBox={`0 0 ${C.width} ${C.height}`} role="group" aria-label={`${MEASURES[y].axis} against ${MEASURES[x].axis}`}>
          <rect className="cmp-plot" x={C.left} y={C.top} width={spanX} height={spanY} />
          <line className="cmp-axis-line" x1={C.left} x2={C.left} y1={C.top} y2={C.bottom} strokeWidth={C.gridLine} />
          <line className="cmp-axis-line" x1={C.left} x2={C.right} y1={C.bottom} y2={C.bottom} strokeWidth={C.gridLine} />
          {quadrants && (
            <g data-testid="cmp-quadrants">
              <line className="cmp-divider" x1={lineX(x === "attendance" ? attendanceLine : fasterLine)} x2={lineX(x === "attendance" ? attendanceLine : fasterLine)}
                y1={C.top} y2={C.bottom} strokeWidth={C.gridLine} strokeDasharray={dashed(C.gridDash)} />
              <line className="cmp-divider" x1={C.left} x2={C.right} y1={lineY(y === "attendance" ? attendanceLine : fasterLine)} y2={lineY(y === "attendance" ? attendanceLine : fasterLine)}
                strokeWidth={C.gridLine} strokeDasharray={dashed(C.gridDash)} />
              <text className="cmp-corner" style={font} x={C.left + C.cornerInset} y={C.top + C.cornerInset} dominantBaseline="hanging">{corners.lowXHighY}</text>
              <text className="cmp-corner cmp-corner-good" style={font} x={C.right - C.cornerInset} y={C.top + C.cornerInset} dominantBaseline="hanging" textAnchor="end">{corners.highHigh}</text>
              <text className="cmp-corner cmp-corner-push" style={font} x={C.left + C.cornerInset} y={C.bottom - C.cornerInset}>{corners.lowLow}</text>
              <text className="cmp-corner" style={font} x={C.right - C.cornerInset} y={C.bottom - C.cornerInset} textAnchor="end">{corners.highXLowY}</text>
            </g>
          )}
          <text className="rc-axis" style={font} x={(C.left + C.right) / 2} y={C.bottom + C.axisLabelDrop} textAnchor="middle">{`${MEASURES[x].axis} →`}</text>
          <text className="rc-axis" style={font} x={C.labelOffset} y={(C.top + C.bottom) / 2} textAnchor="middle"
            transform={`rotate(-90 ${C.labelOffset} ${(C.top + C.bottom) / 2})`} dominantBaseline="hanging">{`${MEASURES[y].axis} →`}</text>
          {dots.map((r) => {
            const on = ticked.has(r.id);
            const cx = px(measureValue(r, x) as number);
            const cy = py(measureValue(r, y) as number);
            const flip = cx > C.right - C.nameFlip;
            const tick = () => onTick(r.id);
            return (
              <g key={r.id} className="cmp-point" role="button" tabIndex={0} aria-pressed={on}
                aria-label={`${r.name}, ${MEASURES[x].label} ${measureText(r, x)}, ${MEASURES[y].label} ${measureText(r, y)}`}
                onClick={tick} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tick(); } }}>
                <circle className="cmp-hit" data-testid="cmp-hit" cx={cx} cy={cy} r={(C.hitPx / 2) * scale} />
                {on && <circle className="cmp-ring" cx={cx} cy={cy} r={C.dotTicked + C.ring * 2} strokeWidth={C.ring} />}
                <circle className={`cmp-dot-svg cmp-group-${r.group}`} cx={cx} cy={cy} r={on ? C.dotTicked : C.dot} />
                <text className={on ? "cmp-dot-name cmp-dot-name-on" : "cmp-dot-name"} style={font} x={flip ? cx - C.nameGap : cx + C.nameGap} y={cy}
                  textAnchor={flip ? "end" : "start"} dominantBaseline="middle">{r.firstName}</text>
              </g>
            );
          })}
        </svg>
      )}
      <div className="cmp-legend">
        {groups.map((g) => (
          <span key={g} className="cmp-legend-item"><span className={`cmp-dot cmp-group-${g}`} aria-hidden="true" />{GROUP_NAMES[g]}</span>
        ))}
        <span>Ringed = ticked.</span>
        {left && <span>{left}</span>}
      </div>
    </section>
  );
}
