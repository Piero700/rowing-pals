import { View } from "react-native";
import { IconButton } from "@/design/Buttons";
import { useColours } from "@/design/theme";
import { radius, size, space } from "@/design/tokens";
import { Txt } from "@/design/Txt";

/** Something that went wrong, just above the tab bar, so it's seen wherever the page is scrolled to. */
export function Notice({ text, onClose }: { text: string; onClose: () => void }) {
  const colours = useColours();
  return (
    <View accessibilityLiveRegion="assertive" style={{ position: "absolute", left: space.screen, right: space.screen, bottom: size.tabBar + size.tabBottom + space.loose, flexDirection: "row", alignItems: "center", gap: space.gap, padding: space.loose, borderRadius: radius.card, borderWidth: size.hairline, borderColor: colours.error, backgroundColor: colours.card }}>
      <Txt kind="meta" colour="error" style={{ flex: 1 }}>{text}</Txt>
      <IconButton name="close" label="Dismiss" onPress={onClose} />
    </View>
  );
}
