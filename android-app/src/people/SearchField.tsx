import { useEffect, useState } from "react";
import { View } from "react-native";
import { Icon } from "@/design/Icon";
import { Group, GroupField } from "@/design/Grouped";
import { useColours } from "@/design/theme";
import { icon, space } from "@/design/tokens";

const PAUSE_MS = 250;
/** What's typed, a moment after typing stops. */
export function useSettled(text: string): string {
  const [settled, setSettled] = useState(text);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(text), PAUSE_MS);
    return () => clearTimeout(timer);
  }, [text]);
  return settled;
}

export function SearchField({ placeholder, value, onChange }: { placeholder: string; value: string; onChange: (text: string) => void }) {
  const colours = useColours();
  return (
    <Group>
      <View style={{ flexDirection: "row", alignItems: "center", paddingLeft: space.card, backgroundColor: colours.card }}>
        <Icon name="search" size={icon.detail} colour="inkSecondary" />
        <View style={{ flex: 1 }}><GroupField placeholder={placeholder} value={value} onChangeText={onChange} autoCapitalize="none" autoCorrect={false} returnKeyType="search" /></View>
      </View>
    </Group>
  );
}
