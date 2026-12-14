import type { ReactNode } from "react";
import { useVersion } from "./VersionContext";

/** Today's page or the new one, by the switch. */
export function ByVersion({ old, new: next }: { old: ReactNode; new: ReactNode }) {
  return <>{useVersion().version === "new" ? next : old}</>;
}
