import { View } from "react-native";
import { useColours } from "@/design/theme";
import { radius, space, type Colours } from "@/design/tokens";
import { Txt } from "@/design/Txt";

/** A small word beside a name or a number. */
export function Tag({ text, label, on, fill = "raised" }: { text: string; label?: string; on?: keyof Colours; fill?: keyof Colours }) {
  const colours = useColours();
  return (
    <View accessible accessibilityLabel={label ?? text} style={{ alignSelf: "flex-start", paddingHorizontal: space.chip, paddingVertical: space.hair, borderRadius: radius.tag, backgroundColor: colours[fill] }}>
      <Txt kind="tag" colour={on ?? "inkSecondary"}>{text}</Txt>
    </View>
  );
}

/** The numbers read from the photo were changed by hand. */
export const EditedTag = () => <Tag text="Edited" />;
