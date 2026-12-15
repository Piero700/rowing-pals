import { useId, useState, type KeyboardEvent, type PointerEvent } from "react";
import { dayMonth } from "../rowers/dayMonth";
import { useWidth } from "../shared/useWidth";
import { OVER_TIME_CHART as C } from "../tokens";
import { clock, datedDays, spread, timeGrid } from "./chartScale";
import type { OverTimeLine } from "./compareModel";

/** A line's colour and dash: six colours, then the same six dashed, so no two lines ever look the same. */
const colourOf = (slot: number) => `ot-line-${(slot % C.colours) + 1}`;
const dashOf = (slot: number) => C.dashes[Math.floor(slot / C.colours) % C.dashes.length] || undefined;

const diamond = (x: number, y: number) => `M ${x} ${y - C.diamond} L ${x + C.diamond} ${y} L ${x} ${y + C.diamond} L ${x - C.diamond} ${y} Z`;

/** Two rowers with one first name are told apart by their whole names. */
const shortName = (l: OverTimeLine, all: readonly OverTimeLine[]) => (all.some((o) => o.id !== l.id && o.firstName === l.firstName) ? l.name : l.firstName);

function Swatch({ slot }: { slot: number }) {
  return (
    <svg className={`ot-swatch ${colourOf(slot)}`} viewBox="0 0 18 8" aria-hidden="true">
      <line x1={1} x2={17} y1={4} y2={4} strokeWidth={C.line} strokeDasharray={dashOf(slot)} />
    </svg>
  );
}

/**
 * Predicted 2k over the period (decision 130): a line for each rower given, named in the title when there is one. Times go
 * up the side with the fastest at the top, dates along the foot, a point a week, and a diamond for each 2k test read from a
 * photo. Up to six lines are named at their ends with the latest time; more than that, or a phone, get a legend. Pointing at a week, or
 * the arrow keys, says everybody's time; a screen reader gets the same numbers as a table.
 */
export function OverTimeChart({ lines, days, pending = false }: { lines: readonly OverTimeLine[]; days: readonly Date[]; pending?: boolean }) {
  const title = useId();
  const { ref, width } = useWidth<HTMLDivElement>(C.width);
  const [at, setAt] = useState<number | null>(null);
  const drawn = lines.filter((l) => l.points.length > 0 || l.tests.length > 0);
  const missing = lines.filter((l) => l.points.length === 0);

  const head = (
    <div className="ot-head">
      <h2 className="cmp-section-title" id={title}>{`Predicted 2k${lines.length === 1 ? ` · ${lines[0].name}` : ""} · faster is up`}</h2>
      {!pending && drawn.some((l) => l.tests.length > 0) && (
        <span className="ot-key"><svg className="ot-key-mark" viewBox="0 0 12 12" aria-hidden="true"><path d={diamond(6, 6)} /></svg>2k test from a photo</span>
      )}
    </div>
  );
  if (pending || drawn.length === 0) {
    return (
      <section className="cmp-card cmp-section" id="rowers-chart" aria-labelledby={title} tabIndex={-1}>
        {head}
        <p className="cal-note" aria-busy={pending || undefined}>
          {pending ? "Working out predictions…"
            : lines.length === 0 ? "Nobody here has a predicted 2k in this period. Predictions come from rowers’ erg posts."
              : `${lines.length === 1 ? `${lines[0].name} has no` : "None of these rowers has a"} predicted 2k in this period. Predictions come from erg posts.`}
        </p>
      </section>
    );
  }

  const named = drawn.length <= C.named && width >= C.namesFrom;
  const label = (l: OverTimeLine) => `${shortName(l, drawn)} ${clock((l.points[l.points.length - 1] ?? l.tests[l.tests.length - 1]).seconds)}`;
  const nameWidth = named ? Math.min(Math.max(...drawn.map((l) => label(l).length)) * C.letter + C.nameGap, width * C.nameMaxShare) : 0;
  const right = width - C.right - nameWidth;
  const bottom = C.height - C.foot;
  const first = days[0].getTime();
  const last = days[days.length - 1].getTime();
  const x = (day: Date) => (last > first ? C.left + ((right - C.left) * (day.getTime() - first)) / (last - first) : (C.left + right) / 2);
  const grid = timeGrid(drawn.flatMap((l) => [...l.points, ...l.tests].map((p) => p.seconds)));
  const y = (s: number) => C.top + ((bottom - C.top) * (s - grid[0])) / (grid[grid.length - 1] - grid[0]);
  const dated = datedDays(days.length, right - C.left);
  const ends = drawn.map((l) => {
    const end = l.points[l.points.length - 1] ?? l.tests[l.tests.length - 1];
    return { id: l.id, x: x(end.day), y: y(end.seconds) };
  });
  const rows = spread(ends, C.nameSpacing, C.top, bottom);
  // A day the keyboard or pointer was on may be gone once the period changes.
  const shown = at !== null && at < days.length ? at : null;

  const nearest = (e: PointerEvent<HTMLElement>) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
    let best = 0;
    days.forEach((d, i) => { if (Math.abs(x(d) - px) < Math.abs(x(days[best]) - px)) best = i; });
    setAt(best);
  };
  const onKey = (e: KeyboardEvent) => {
    const step = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
    if (step !== 0) {
      e.preventDefault();
      setAt(Math.max(0, Math.min(days.length - 1, (shown ?? (step > 0 ? -1 : days.length)) + step)));
    } else if (e.key === "Escape") setAt(null);
  };

  return (
    <section className="cmp-card cmp-section" id="rowers-chart" aria-labelledby={title} tabIndex={-1}>
      {head}
      <div ref={ref} className="ot-plot" role="group" aria-label="Predicted 2k by week. Use the left and right arrow keys to read a week." tabIndex={0}
        onPointerMove={nearest} onPointerDown={nearest} onPointerLeave={(e) => { if (e.pointerType === "mouse") setAt(null); }} onKeyDown={onKey} onBlur={() => setAt(null)}>
        <svg width={width} height={C.height} viewBox={`0 0 ${width} ${C.height}`} aria-hidden="true">
          {grid.map((s) => (
            <g key={s}>
              <line className="ot-grid" x1={C.left} x2={right} y1={y(s)} y2={y(s)} />
              <text className="ot-axis" x={C.left - C.labelOffset} y={y(s)} textAnchor="end" dominantBaseline="middle">{clock(s)}</text>
            </g>
          ))}
          {dated.map((i) => (
            <text key={i} className="ot-axis" x={x(days[i])} y={bottom + C.dateDrop} textAnchor="middle">{dayMonth(days[i])}</text>
          ))}
          {shown !== null && <line className="ot-at" x1={x(days[shown])} x2={x(days[shown])} y1={C.top} y2={bottom} />}
          {drawn.map((l) => (
            <g key={l.id} className={colourOf(l.slot)} data-testid={`line-${l.id}`}>
              <path className="ot-line" d={l.points.map((p, i) => `${i === 0 ? "M" : "L"} ${x(p.day)} ${y(p.seconds)}`).join(" ")}
                strokeWidth={C.line} strokeDasharray={dashOf(l.slot)} />
              {l.points.map((p) => <circle key={p.day.getTime()} className="ot-dot" cx={x(p.day)} cy={y(p.seconds)} r={C.dot} />)}
              {l.tests.map((t, i) => <path key={i} className="ot-test" d={diamond(x(t.day), y(t.seconds))} />)}
            </g>
          ))}
          {named && drawn.map((l, i) => (
            <text key={l.id} className="ot-name" data-testid={`line-end-${l.id}`} x={ends[i].x + C.nameGap} y={rows.get(l.id)} dominantBaseline="middle">{label(l)}</text>
          ))}
        </svg>
        {shown !== null && <Readout day={days[shown]} since={shown > 0 ? days[shown - 1] : null} lines={drawn} left={x(days[shown]) < width / 2} x={x(days[shown])} width={width} />}
      </div>
      {!named && (
        <ul className="ot-legend" aria-label="Lines">
          {drawn.map((l) => <li key={l.id}><Swatch slot={l.slot} />{label(l)}</li>)}
        </ul>
      )}
      <ChartTable lines={drawn} days={days} />
      {missing.length > 0 && <p className="cal-note">{`No prediction in this period: ${missing.map((l) => l.name).join(", ")}.`}</p>}
    </section>
  );
}

/** One week's times, fastest first, and the tests set since the week before. */
function Readout({ day, since, lines, left, x, width }: { day: Date; since: Date | null; lines: readonly OverTimeLine[]; left: boolean; x: number; width: number }) {
  const times = lines.flatMap((l) => l.points.filter((p) => p.day.getTime() === day.getTime()).map((p) => ({ l, seconds: p.seconds }))).sort((a, b) => a.seconds - b.seconds);
  const tests = lines.flatMap((l) => l.tests.filter((t) => t.day <= day && (since === null || t.day > since)).map((t) => ({ l, ...t })));
  return (
    <div className="ot-readout" role="status" style={left ? { left: x + C.nameGap } : { right: width - x + C.nameGap }}>
      <strong className="num">{dayMonth(day)}</strong>
      {times.length === 0 && <span>No predictions</span>}
      {times.map(({ l, seconds }) => <span key={l.id}><Swatch slot={l.slot} />{shortName(l, lines)} <b className="num">{clock(seconds)}</b></span>)}
      {tests.map((t) => <span key={`${t.l.id}${t.day.getTime()}`} className="num">{`${shortName(t.l, lines)}’s test, ${dayMonth(t.day)}: ${clock(t.seconds)}`}</span>)}
    </div>
  );
}

/** The chart's numbers for a screen reader. */
function ChartTable({ lines, days }: { lines: readonly OverTimeLine[]; days: readonly Date[] }) {
  return (
    <div className="coach-visually-hidden">
      <table>
        <caption>Predicted 2k by week, with 2k tests</caption>
        <thead><tr><th scope="col">Rower</th>{days.map((d) => <th key={d.getTime()} scope="col">{dayMonth(d)}</th>)}<th scope="col">2k tests</th></tr></thead>
        <tbody>
          {lines.map((l) => (
            <tr key={l.id}>
              <th scope="row">{l.name}</th>
              {days.map((d) => <td key={d.getTime()}>{clockOr(l.points.find((p) => p.day.getTime() === d.getTime())?.seconds)}</td>)}
              <td>{l.tests.length === 0 ? "None" : l.tests.map((t) => `${dayMonth(t.day)}: ${clock(t.seconds)}`).join(", ")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
const clockOr = (seconds: number | undefined) => (seconds === undefined ? "No prediction" : clock(seconds));
