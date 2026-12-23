import { View } from "react-native";
import { MessageCard } from "@/design/MessageCard";
import { useColours } from "@/design/theme";
import { space } from "@/design/tokens";
import { TabHeader } from "@/shell/TabHeader";

/** Not built yet. */
export default function RankingsScreen() {
  const colours = useColours();
  return (
    <View style={{ flex: 1, backgroundColor: colours.ground }}>
      <TabHeader title="Rankings" />
      <View style={{ paddingHorizontal: space.screen }}><MessageCard title="Not in this test version yet" body="This part of the Android app is still being built." /></View>
    </View>
  );
}
