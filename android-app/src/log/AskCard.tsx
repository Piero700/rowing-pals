import { View } from "react-native";
import { Press } from "@/design/Press";
import { useColours } from "@/design/theme";
import { radius, size, space } from "@/design/tokens";
import { Txt } from "@/design/Txt";

type Props = { title: string; detail: string; yes: string; no: string; onYes: () => void; onNo: () => void };

/** Something the photo suggests, for the rower to agree with or not. */
export function AskCard({ title, detail, yes, no, onYes, onNo }: Props) {
  const colours = useColours();
  const button = { minHeight: size.tap, justifyContent: "center", paddingHorizontal: space.screen, borderRadius: radius.input } as const;
  return (
    <View style={{ gap: space.gap, padding: space.loose, borderRadius: radius.card, borderWidth: size.hairline, borderColor: colours.brand, backgroundColor: colours.brandSoft }}>
      <View style={{ gap: space.hair }}>
        <Txt kind="row">{title}</Txt>
        <Txt kind="meta" colour="inkSecondary">{detail}</Txt>
      </View>
      <View style={{ flexDirection: "row", gap: space.tight }}>
        <Press accessibilityLabel={`${title} ${yes}`} onPress={onYes} style={[button, { backgroundColor: colours.brand }]}><Txt kind="row" colour="onBrand">{yes}</Txt></Press>
        <Press accessibilityLabel={`${title} ${no}`} onPress={onNo} style={[button, { backgroundColor: colours.raised }]}><Txt kind="row">{no}</Txt></Press>
      </View>
    </View>
  );
}
