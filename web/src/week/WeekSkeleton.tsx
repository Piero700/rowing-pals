/** Three empty cards where the days will be, so a slow connection shows the page is coming. */
export function WeekSkeleton() {
  return (
    <>
      <p className="go-visually-hidden">Loading…</p>
      {[1, 2, 3].map((n) => <div key={n} className="go-skeleton" aria-hidden="true" />)}
    </>
  );
}
