/** The bar under a rower's week: how much of the weekly target they've done, red while they're behind the pro-rata
 *  share (decision 43). The figures beside it say the same in words, so it is hidden from readers. */
export function TargetBar({ metres, target, behind }: { metres: number; target: number; behind: boolean }) {
  const fraction = target > 0 ? Math.min(1, metres / target) : 0;
  return (
    <div className="rc-target" aria-hidden="true">
      <div className={behind ? "rc-target-fill rc-target-behind" : "rc-target-fill"} style={{ width: `${fraction * 100}%` }} />
    </div>
  );
}
