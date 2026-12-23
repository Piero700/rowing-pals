import { Image } from "expo-image";
import { StyleSheet, View } from "react-native";
import { useColours } from "@/design/theme";
import { Txt } from "@/design/Txt";
import { size } from "@/design/tokens";
import { useAvatarUrl } from "@/lib/avatars";

export const initialsOf = (name: string): string => name.split(" ").filter(Boolean).slice(0, 2).map((word) => [...word][0]).join("").toUpperCase();

/** Someone's picture, or their initials, with a flame when they are on a streak. */
export function Avatar({ id, name, diameter = size.avatar, streakDays = 0 }: { id?: string | null; name: string; diameter?: number; streakDays?: number }) {
  const colours = useColours();
  const url = useAvatarUrl(id);
  const badge = (diameter * 23) / 41;
  const nudge = (-diameter * 5) / 41;
  return (
    <View style={{ width: diameter, height: diameter }} importantForAccessibility="no-hide-descendants">
      <View style={{ width: diameter, height: diameter, borderRadius: diameter / 2, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: colours.raised }}>
        <Txt colour="records" allowFontScaling={false} numberOfLines={1} style={{ fontSize: diameter * 0.36, lineHeight: diameter * 0.46, fontWeight: "700" }}>{initialsOf(name)}</Txt>
        {url ? <Image source={{ uri: url }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
      </View>
      {streakDays > 0 ? (
        <View style={{ position: "absolute", top: nudge, right: nudge, width: badge, height: badge, borderRadius: badge / 2, alignItems: "center", justifyContent: "center", backgroundColor: colours.card }}>
          <Txt allowFontScaling={false} style={{ fontSize: badge * 0.6, lineHeight: badge * 0.85 }}>🔥</Txt>
        </View>
      ) : null}
    </View>
  );
}
