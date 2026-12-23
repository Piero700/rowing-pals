import { useState } from "react";
import { TextInput, View } from "react-native";
import { useColours } from "@/design/theme";
import { radius, size, space, type } from "@/design/tokens";
import { Txt } from "@/design/Txt";

type Props = {
  label?: string; name: string; placeholder: string; shown: string; tidy: (text: string) => string;
  /** False when what's typed can't be read; the box goes red and leaving it puts back the last good number. */
  onType: (text: string) => boolean; onEnter?: () => void; onUnreadable?: () => void;
  decimal?: boolean; check?: boolean; compact?: boolean; autoFocus?: boolean;
};

/** A box for one number. Each readable keystroke counts straight away, so what is posted is always what is shown. */
export function NumberBox({ label, name, placeholder, shown, tidy, onType, onEnter, onUnreadable, decimal = false, check = false, compact = false, autoFocus }: Props) {
  const colours = useColours();
  const [typing, setTyping] = useState<string | null>(null);
  const [wrong, setWrong] = useState(false);
  const change = (raw: string) => {
    const text = tidy(raw);
    setTyping(text);
    setWrong(!onType(text) && text !== "");
  };
  const leave = () => {
    if (typing !== null && (wrong || typing === "")) onUnreadable?.();
    setTyping(null);
    setWrong(false);
  };
  const edge = wrong ? colours.error : check ? colours.brand : colours.line;
  const thick = wrong || check ? 2 : size.hairline;
  return (
    <View style={{ flex: 1, gap: space.chip }}>
      {label ? <Txt kind="labelStrong" colour="inkSecondary" numberOfLines={1}>{label}</Txt> : null}
      <TextInput accessibilityLabel={check ? `${name}, worth a check` : name} placeholder={placeholder} placeholderTextColor={colours.inkFaint} selectionColor={colours.brand} maxFontSizeMultiplier={1.4} autoFocus={autoFocus}
        keyboardType={decimal ? "decimal-pad" : "number-pad"} value={typing ?? shown} onChangeText={change} onBlur={leave}
        onFocus={() => {
          onEnter?.();
          setTyping(shown);
        }}
        style={[compact ? type.detail : type.body, { lineHeight: undefined, minWidth: 0, minHeight: compact ? size.tap : size.box, paddingVertical: 0, paddingHorizontal: compact ? space.tight : space.card, borderRadius: radius.input, borderWidth: thick, borderColor: edge, backgroundColor: colours.card, color: colours.ink, fontVariant: ["tabular-nums"] }]} />
    </View>
  );
}
