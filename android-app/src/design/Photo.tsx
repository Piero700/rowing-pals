import { Image } from "expo-image";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { useColours } from "./theme";
import { space } from "./tokens";
import { Txt } from "./Txt";

/** A photo filling its box, on a plain panel until it arrives. */
export function Photo({ url, label, style, caption, fit = "cover" }: { url: string | null | undefined; label?: string; style?: StyleProp<ViewStyle>; caption?: string; fit?: "cover" | "contain" }) {
  const colours = useColours();
  return (
    <View accessible={Boolean(label)} accessibilityRole="image" accessibilityLabel={label} style={[{ overflow: "hidden", backgroundColor: colours.raised, justifyContent: "flex-end" }, style]}>
      {url ? <Image source={{ uri: url, cacheKey: url.split("?")[0] }} style={StyleSheet.absoluteFill} contentFit={fit} transition={120} /> : null}
      {!url && caption ? <Txt kind="tag" colour="inkSecondary" style={{ alignSelf: "center", paddingBottom: space.tight }}>{caption}</Txt> : null}
    </View>
  );
}
