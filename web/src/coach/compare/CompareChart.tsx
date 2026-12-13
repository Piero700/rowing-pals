import { GROUP_NAMES, ROWER_GROUPS } from "../rules/rowerGroup";
import { COMPARE_CHART as C, NEEDS } from "../tokens";
import { ACROSS, MEASURES, UP, charted, domain, measureText, measureValue, type CompareRow, type Measure } from "./compareModel";
import { QUADRANT_NAMES } from "./compareRules";

const dashed = (d: readonly number[]) => d.join(" ");

function Choices({ label, options, value, other, onPick }: { label: string; options: readonly Measure[]; value: Measure; other: Measure; onPick: (m: Measure) => void }) {
  return (
    <div className="cmp-choices" role="group" aria-label={label}>
      <span className="cmp-choices-label">{label}</span>
      {options.map((m) => (
        <button key={m} type="button" className="cmp-pill" aria-pressed={m === value} disabled={m === other && m !== value} onClick={() => onPick(m)}>
          {MEASURES[m].label}
        </button>
      ))}
    </div>
  );
}

/**
 * Any two measures against each other, one dot per rower in their group's colour with their first name beside it (the
 * V3 board). Tapping a dot ticks the rower; ticked dots are larger and ringed. The four corners are named only for
 * attendance across and Getting faster up, split on the lines Needs you and the table use.
 */
export function CompareChart(
  { rows, x, y, onX, onY, ticked, onTick }:
  { rows: readonly CompareRow[]; x: Measure; y: Measure; onX: (m: Measure) => void; onY: (m: Measure) => void; ticked: ReadonlySet<string>; onTick: (id: string) => void },
) {
  const dots = charted(rows, x, y);
  const [x0, x1] = domain(x, dots.map((r) => measureValue(r, x) as number));
  const [y0, y1] = domain(y, dots.map((r) => measureValue(r, y) as number));
  const px = (v: number) => C.left + ((C.right - C.left) * (v - x0)) / (x1 - x0);
  const py = (v: number) => C.bottom - ((C.bottom - C.top) * (v - y0)) / (y1 - y0);
  const quadrants = x === "attendance" && y === "improved";
  const groups = ROWER_GROUPS.filter((g) => g !== "notSet" && rows.some((r) => r.group === g));

  return (
    <section className="cmp-card cmp-section" aria-labelledby="cmp-chart-title">
      <div className="cmp-section-head">
        <h2 className="cmp-section-title" id="cmp-chart-title">Compare chart · one dot per rower</h2>
        <Choices label="Across" options={ACROSS} value={x} other={y} onPick={onX} />
        <Choices label="Up" options={UP} value={y} other={x} onPick={onY} />
      </div>
      {dots.length === 0 ? (
        <p className="cal-note">Nobody here has both of these yet.</p>
      ) : (
        <svg className="cmp-chart" viewBox={`0 0 ${C.width} ${C.height}`} role="group" aria-label={`${MEASURES[y].axis} against ${MEASURES[x].axis}`}>
          <rect className="cmp-plot" x={C.left} y={C.top} width={C.right - C.left} height={C.bottom - C.top} />
          <line className="cmp-axis-line" x1={C.left} x2={C.left} y1={C.top} y2={C.bottom} strokeWidth={C.gridLine} />
          <line className="cmp-axis-line" x1={C.left} x2={C.right} y1={C.bottom} y2={C.bottom} strokeWidth={C.gridLine} />
          {quadrants && (
            <g data-testid="cmp-quadrants">
              <line className="cmp-divider" x1={px(NEEDS.attendanceBelow * 100)} x2={px(NEEDS.attendanceBelow * 100)} y1={C.top} y2={C.bottom}
                strokeWidth={C.gridLine} strokeDasharray={dashed(C.gridDash)} />
              <line className="cmp-divider" x1={C.left} x2={C.right} y1={py(-NEEDS.fasterBy)} y2={py(-NEEDS.fasterBy)}
                strokeWidth={C.gridLine} strokeDasharray={dashed(C.gridDash)} />
              <text className="cmp-corner" x={C.left + C.cornerInset} y={C.top + C.cornerInset} dominantBaseline="hanging">{QUADRANT_NAMES.fasterMissing}</text>
              <text className="cmp-corner cmp-corner-good" x={C.right - C.cornerInset} y={C.top + C.cornerInset} dominantBaseline="hanging" textAnchor="end">{QUADRANT_NAMES.comingFaster}</text>
              <text className="cmp-corner cmp-corner-push" x={C.left + C.cornerInset} y={C.bottom - C.cornerInset}>{QUADRANT_NAMES.push}</text>
              <text className="cmp-corner" x={C.right - C.cornerInset} y={C.bottom - C.cornerInset} textAnchor="end">{QUADRANT_NAMES.comingNotFaster}</text>
            </g>
          )}
          <text className="rc-axis" x={(C.left + C.right) / 2} y={C.bottom + C.axisLabelDrop} textAnchor="middle">{`${MEASURES[x].axis} →`}</text>
          <text className="rc-axis" x={C.labelOffset} y={(C.top + C.bottom) / 2} textAnchor="middle"
            transform={`rotate(-90 ${C.labelOffset} ${(C.top + C.bottom) / 2})`} dominantBaseline="hanging">{`${MEASURES[y].axis} →`}</text>
          {dots.map((r) => {
            const on = ticked.has(r.id);
            const cx = px(measureValue(r, x) as number);
            const cy = py(measureValue(r, y) as number);
            const tick = () => onTick(r.id);
            return (
              <g key={r.id} className="cmp-point" role="button" tabIndex={0} aria-pressed={on}
                aria-label={`${r.name}, ${MEASURES[x].label} ${measureText(r, x)}, ${MEASURES[y].label} ${measureText(r, y)}`}
                onClick={tick} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tick(); } }}>
                <circle className="cmp-hit" cx={cx} cy={cy} r={C.hit} />
                {on && <circle className="cmp-ring" cx={cx} cy={cy} r={C.dotTicked + C.ring * 2} strokeWidth={C.ring} />}
                <circle className={`cmp-dot-svg cmp-group-${r.group}`} cx={cx} cy={cy} r={on ? C.dotTicked : C.dot} />
                <text className={on ? "cmp-dot-name cmp-dot-name-on" : "cmp-dot-name"} x={cx > C.right - C.nameFlip ? cx - C.nameGap : cx + C.nameGap} y={cy}
                  textAnchor={cx > C.right - C.nameFlip ? "end" : "start"} dominantBaseline="middle">{r.firstName}</text>
              </g>
            );
          })}
        </svg>
      )}
      <div className="cmp-legend">
        {groups.map((g) => (
          <span key={g} className="cmp-legend-item"><span className={`cmp-dot cmp-group-${g}`} aria-hidden="true" />{GROUP_NAMES[g]}</span>
        ))}
        <span>Ringed = ticked. Rowers with no erg posts aren’t on the chart.</span>
      </div>
    </section>
  );
}
