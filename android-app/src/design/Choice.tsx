import { View } from "react-native";
import { Icon } from "./Icon";
import { Press } from "./Press";
import { useColours } from "./theme";
import { icon, radius, space } from "./tokens";
import { Txt } from "./Txt";

/** One of two or three big choices, with a line saying what it means. */
export function Choice({ title, detail, selected, onPress }: { title: string; detail: string; selected: boolean; onPress: () => void }) {
  const colours = useColours();
  return (
    <Press accessibilityRole="radio" accessibilityState={{ checked: selected }} accessibilityLabel={`${title}. ${detail}`} onPress={onPress}
      style={{ flexDirection: "row", alignItems: "center", gap: space.loose, padding: space.card, borderRadius: radius.input, borderWidth: 1.5, borderColor: selected ? colours.brand : colours.line, backgroundColor: colours.card }}>
      <View style={{ flex: 1 }}>
        <Txt kind="row">{title}</Txt>
        <Txt kind="meta" colour="inkSecondary">{detail}</Txt>
      </View>
      <View style={{ width: icon.regular }}>{selected ? <Icon name="check" size={icon.small} colour="brand" /> : null}</View>
    </Press>
  );
}
