import type { ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { useColours } from "@/design/theme";
import { radius, size, space } from "@/design/tokens";
import { Txt } from "@/design/Txt";

/** A card at the top of the Feed. `tinted` ones are about today: a workout to do, a boat to be in. */
export function FeedPanel({ tinted = false, style, children }: { tinted?: boolean; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const colours = useColours();
  return (
    <View style={{ borderRadius: radius.feedCard, borderWidth: size.hairline, borderColor: colours.cardEdge, backgroundColor: colours.card, overflow: "hidden" }}>
      <View style={[{ gap: space.tight, padding: space.card, backgroundColor: tinted ? colours.brandSoft : undefined }, style]}>{children}</View>
    </View>
  );
}

export function PanelTop({ title, chip }: { title: string; chip?: string }) {
  const colours = useColours();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.tight }}>
      <Txt kind="metaStrong" colour="brand" style={{ flexShrink: 1 }}>{title}</Txt>
      {chip ? <View style={{ paddingHorizontal: space.tight, paddingVertical: space.hair, borderRadius: radius.chip, backgroundColor: colours.brandSoft }}><Txt kind="labelStrong" colour="brand">{chip}</Txt></View> : null}
    </View>
  );
}
