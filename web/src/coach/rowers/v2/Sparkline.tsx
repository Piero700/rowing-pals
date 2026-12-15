import { clock } from "../../compare/chartScale";
import type { LinePoint } from "../../compare/compareModel";
import { SPARKLINE as S } from "../../tokens";

/** A rower's predicted 2k over the last 8 weeks as a small line, faster up, with a dot on the latest. Its first and last
 *  times are read out, and shown on hover. */
export function Sparkline({ points }: { points: readonly LinePoint[] }) {
  if (points.length < 2) return <span className="cmp-faint">—</span>;
  const times = points.map((p) => p.seconds);
  const middle = (Math.min(...times) + Math.max(...times)) / 2;
  const span = Math.max(Math.max(...times) - Math.min(...times), S.minSpanSeconds);
  const first = points[0].day.getTime();
  const length = points[points.length - 1].day.getTime() - first;
  const at = points.map((p) => ({
    x: S.pad + ((S.width - 2 * S.pad) * (p.day.getTime() - first)) / length,
    y: S.height / 2 + ((S.height - 2 * S.pad) * (p.seconds - middle)) / span,
  }));
  const last = at[at.length - 1];
  const words = `From ${clock(times[0])} to ${clock(times[times.length - 1])}`;
  return (
    <span className="rt-spark" title={words}>
      <svg width={S.width} height={S.height} viewBox={`0 0 ${S.width} ${S.height}`} aria-hidden="true">
        <polyline points={at.map((p) => `${p.x},${p.y}`).join(" ")} strokeWidth={S.line} />
        <circle cx={last.x} cy={last.y} r={S.dot} />
      </svg>
      <span className="coach-visually-hidden">{words}</span>
    </span>
  );
}
