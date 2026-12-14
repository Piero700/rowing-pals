import { hintsVisible } from "./hintStore";

export const RIGGING_HINT = "Rigging: how the boat is set up for each seat (stroke side or bow side).";
export const BOAT_TYPE_HINT = "Boat type: how many rowers, whether it has a cox, and sculling or sweep.";

/** A one-line explanation of a specialist word, shown for the first 7 days of use. */
export function Hint({ text, now }: { text: string; now?: Date }) {
  if (!hintsVisible(now ?? new Date())) return null;
  return <p className="form-notice">{text}</p>;
}
