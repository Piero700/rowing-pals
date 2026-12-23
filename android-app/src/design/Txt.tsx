import { Text, type TextProps } from "react-native";
import { useColours } from "./theme";
import { type, type Colours, type TypeName } from "./tokens";

type Props = TextProps & { kind?: TypeName; colour?: keyof Colours };

/** All text in the app. Numbers always line up in columns (tabular figures), and the phone's text size is respected up to 1.4×. */
export function Txt({ kind = "detail", colour = "ink", style, ...rest }: Props) {
  const colours = useColours();
  return <Text maxFontSizeMultiplier={1.4} {...rest} style={[type[kind], { color: colours[colour], fontVariant: ["tabular-nums"] }, style]} />;
}
