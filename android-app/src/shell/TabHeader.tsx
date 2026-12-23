import type { ReactNode } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColours } from "@/design/theme";
import { size, space } from "@/design/tokens";
import { Txt } from "@/design/Txt";

/** The title at the top of a tab, with its buttons on the right. */
export function TabHeader({ title, children }: { title: string; children?: ReactNode }) {
  const colours = useColours();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: insets.top, backgroundColor: colours.ground }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.gap, minHeight: size.header, paddingHorizontal: space.section }}>
        <Txt kind="title" accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={{ flex: 1 }}>{title}</Txt>
        {children}
      </View>
    </View>
  );
}
