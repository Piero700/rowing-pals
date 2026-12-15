import type { TierName } from "../../../paceEngine";

/** The last four weeks' metres by training zone: one bar split UT2 … AN in shades of the brand colour, then a legend
 *  with each zone's share. */
export function ZoneMixBar({ shares }: { shares: readonly { zone: TierName; share: number }[] }) {
  if (shares.length === 0) return <p className="rc-empty">No erg posts with a zone in the last 4 weeks.</p>;
  const visible = shares.filter((s) => s.share > 0);
  return (
    <div className="rc-zones">
      <div className="rc-zone-bar" aria-hidden="true">
        {visible.map((s) => (
          <span key={s.zone} className={`rc-zone-${s.zone.toLowerCase()}`} style={{ flexGrow: s.share }} />
        ))}
      </div>
      <ul className="rc-zone-legend">
        {shares.map((s) => (
          <li key={s.zone}>
            <span className={`rc-zone-swatch rc-zone-${s.zone.toLowerCase()}`} aria-hidden="true" />
            <span>{s.zone}</span>
            <span className="rc-faint num">{Math.round(s.share * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
