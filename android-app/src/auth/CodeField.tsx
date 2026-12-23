import { TextInput } from "react-native";
import { useColours } from "@/design/theme";
import { Glass } from "@/design/Glass";
import { radius, size, space, type } from "@/design/tokens";

export const CODE_LENGTHS = { min: 6, max: 10 };
export const isCompleteCode = (code: string) => code.length >= CODE_LENGTHS.min && code.length <= CODE_LENGTHS.max;

export function CodeField({ code, onChange }: { code: string; onChange: (code: string) => void }) {
  const colours = useColours();
  return (
    <Glass radius={radius.input}>
      <TextInput accessibilityLabel="Code" placeholder="Code" placeholderTextColor={colours.inkFaint} autoFocus keyboardType="number-pad" autoComplete="one-time-code"
        value={code} onChangeText={(text) => onChange(text.replace(/\D/g, "").slice(0, CODE_LENGTHS.max))}
        style={[type.groupBest, { lineHeight: undefined, minHeight: size.primaryButton + space.loose, textAlign: "center", color: colours.ink, fontVariant: ["tabular-nums"] }]} />
    </Glass>
  );
}
