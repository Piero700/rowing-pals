import type { NeedTotal } from "./needsYouRules";

/** One of the totals along the top of Needs you; clicking it filters the list. */
export function TotalCard({ total, picked, onPick }: { total: NeedTotal; picked: boolean; onPick: () => void }) {
  return (
    <button type="button" className={picked ? "ny-total ny-total-picked" : "ny-total"} aria-pressed={picked} onClick={onPick}>
      <span className="ny-total-label">{total.label}</span>
      <span className={`ny-total-value num ny-tone-${total.tone}`}>{total.value}</span>
      <span className="ny-total-sub num">{total.sub}</span>
    </button>
  );
}
