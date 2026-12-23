import type { ReactNode } from "react";
import { View } from "react-native";
import { useColours } from "@/design/theme";
import { radius, size, space } from "@/design/tokens";
import { Txt } from "@/design/Txt";

/** What kind of thing it is, in brand blue. */
export function Kind({ text }: { text: string }) {
  const colours = useColours();
  return (
    <View style={{ alignSelf: "flex-start", paddingHorizontal: space.tight, paddingVertical: space.hair, borderRadius: radius.chip, backgroundColor: colours.brandSoft }}>
      <Txt kind="labelStrong" colour="brand">{text}</Txt>
    </View>
  );
}

/** How far along, 0 to 1. Green once it's done. */
export function Bar({ fraction, isDone = false, isMine = true }: { fraction: number; isDone?: boolean; isMine?: boolean }) {
  const colours = useColours();
  return (
    <View importantForAccessibility="no" style={{ height: size.bar, borderRadius: radius.full, overflow: "hidden", backgroundColor: colours.raised }}>
      <View style={{ height: "100%", borderRadius: radius.full, width: `${Math.min(Math.max(fraction, 0), 1) * 100}%`, backgroundColor: isDone ? colours.success : isMine ? colours.brand : colours.inkFaint }} />
    </View>
  );
}

export function Card({ children }: { children: ReactNode }) {
  const colours = useColours();
  return <View style={{ gap: space.tight, padding: space.card, borderRadius: radius.card, borderWidth: size.hairline, borderColor: colours.cardEdge, backgroundColor: colours.card }}>{children}</View>;
}

export function Heading({ title, side }: { title: string; side?: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: space.tight }}>
      <Txt kind="heading" accessibilityRole="header">{title}</Txt>
      {side ? <Txt kind="meta" colour="inkSecondary">{side}</Txt> : null}
    </View>
  );
}
