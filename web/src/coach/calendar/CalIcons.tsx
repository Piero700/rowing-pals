import { RPIcon } from "../../icons/RPIcon";
import type { RPIconName } from "../../icons/rpIcons";

export type CalIconName = RPIconName;

/** One of the app's icons at the Calendar's size; the size is set by the class the caller gives. */
export function CalIcon({ name, className = "cal-icon", weight }: { name: CalIconName; className?: string; weight?: number }) {
  return <RPIcon name={name} className={className} weight={weight} />;
}
