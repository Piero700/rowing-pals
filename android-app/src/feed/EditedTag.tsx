import { View } from "react-native";
import { useColours } from "@/design/theme";
import { radius, space } from "@/design/tokens";
import { Txt } from "@/design/Txt";

/** The numbers read from the photo were changed by hand. */
export function EditedTag() {
  const colours = useColours();
  return (
    <View style={{ alignSelf: "flex-start", paddingHorizontal: space.chip, paddingVertical: space.hair, borderRadius: radius.tag, backgroundColor: colours.raised }}>
      <Txt kind="tag" colour="inkSecondary">Edited</Txt>
    </View>
  );
}
