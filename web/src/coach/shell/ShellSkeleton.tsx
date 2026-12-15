import { useWide } from "./useWide";

/** The coach app's frame while your account loads: the side bar's place and three empty cards, so nothing jumps. */
export function ShellSkeleton() {
  const wide = useWide();
  return (
    <div className="coach-shell coach-v2">
      {wide ? <div className="coach-sidebar" aria-hidden="true" /> : <div className="coach-sidebar-slot" aria-hidden="true" />}
      <main className="coach-main" aria-busy="true">
        <p className="coach-visually-hidden">Loading…</p>
        <div className="d-skeletons" aria-hidden="true">
          <div className="d-skeleton" />
          <div className="d-skeleton" />
          <div className="d-skeleton" />
        </div>
      </main>
    </div>
  );
}
