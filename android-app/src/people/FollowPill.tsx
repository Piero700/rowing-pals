import { useState } from "react";
import { RowButton } from "@/design/Buttons";
import type { FollowState } from "./follows";

export const followLabel = (state: FollowState, followsYou: boolean) =>
  state === "following" ? "Following" : state === "requested" ? "Requested" : followsYou ? "Follow back" : "Follow";

export function FollowPill({ state, followsYou, onPress }: { state: FollowState; followsYou: boolean; onPress: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const press = async () => {
    setBusy(true);
    await onPress();
    setBusy(false);
  };
  return <RowButton title={followLabel(state, followsYou)} prominent={state === "none"} busy={busy} onPress={() => void press()} />;
}
