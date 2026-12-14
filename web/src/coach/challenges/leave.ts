import type { NavigateFunction } from "react-router-dom";

/** Goes back a page when there is one of ours behind this one, otherwise to the Club page (replacing this one), so a deleted
 * challenge or event is never returned to and an address opened cold doesn't leave the app. */
export function leave(navigate: NavigateFunction): void {
  const index = (window.history.state as { idx?: number } | null)?.idx;
  if (typeof index === "number" && index > 0) navigate(-1);
  else navigate("/club", { replace: true });
}
