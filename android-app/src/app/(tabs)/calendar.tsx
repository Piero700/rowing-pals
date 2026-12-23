import { View } from "react-native";
import { MessageCard } from "@/design/MessageCard";
import { useColours } from "@/design/theme";
import { space } from "@/design/tokens";
import { TabHeader } from "@/shell/TabHeader";

/** Not built yet. */
export default function CalendarScreen() {
  const colours = useColours();
  return (
    <View style={{ flex: 1, backgroundColor: colours.ground }}>
      <TabHeader title="Calendar" />
      <View style={{ paddingHorizontal: space.screen }}><MessageCard title="Not in this test version yet" body="This part of the Android app is still being built." /></View>
    </View>
  );
}
