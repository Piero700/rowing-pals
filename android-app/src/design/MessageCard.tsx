import type { ReactNode } from "react";
import { View } from "react-native";
import { useColours } from "./theme";
import { radius, size, space } from "./tokens";
import { Txt } from "./Txt";

/** What a screen says when it has nothing to show, with the next thing to do. */
export function MessageCard({ title, body, children }: { title: string; body: string; children?: ReactNode }) {
  const colours = useColours();
  return (
    <View style={{ gap: space.gap, padding: space.card, borderRadius: radius.feedCard, borderWidth: size.hairline, borderColor: colours.cardEdge, backgroundColor: colours.card }}>
      <Txt kind="name">{title}</Txt>
      <Txt kind="meta" colour="inkSecondary">{body}</Txt>
      {children}
    </View>
  );
}
