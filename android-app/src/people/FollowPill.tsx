import { useState } from "react";
import { Press } from "@/design/Press";
import { useColours } from "@/design/theme";
import { radius, size, space } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import type { FollowState } from "./follows";

export const followLabel = (state: FollowState, followsYou: boolean) =>
  state === "following" ? "Following" : state === "requested" ? "Requested" : followsYou ? "Follow back" : "Follow";

export function FollowPill({ state, followsYou, onPress }: { state: FollowState; followsYou: boolean; onPress: () => Promise<void> }) {
  const colours = useColours();
  const [busy, setBusy] = useState(false);
  const prominent = state === "none";
  const press = async () => {
    setBusy(true);
    await onPress();
    setBusy(false);
  };
  return (
    <Press disabled={busy} onPress={() => void press()} hitSlop={space.chip} accessibilityLabel={followLabel(state, followsYou)}
      style={{ minHeight: size.segment, paddingHorizontal: space.screen, justifyContent: "center", borderRadius: radius.full, opacity: busy ? 0.6 : 1, backgroundColor: prominent ? colours.brand : colours.raised }}>
      <Txt kind="metaStrong" colour={prominent ? "onBrand" : "ink"}>{followLabel(state, followsYou)}</Txt>
    </Press>
  );
}
