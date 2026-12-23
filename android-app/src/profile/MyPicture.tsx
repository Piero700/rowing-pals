import { useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { useAction } from "@/auth/useAction";
import { Group, GroupButton } from "@/design/Grouped";
import { Icon } from "@/design/Icon";
import { Press } from "@/design/Press";
import { Sheet } from "@/design/Sheet";
import { useColours } from "@/design/theme";
import { icon, profile as sizes, radius, space } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { useAvatarUrl } from "@/lib/avatars";
import { Avatar } from "@/people/Avatar";
import { pickAvatar, removeAvatar, saveAvatar } from "./avatarService";

/** Your own picture; tap it to change it. */
export function MyPicture({ id, name, streakDays = 0 }: { id: string; name: string; streakDays?: number }) {
  const colours = useColours();
  const [choosing, setChoosing] = useState(false);
  const { busy, error, run } = useAction();
  const has = useAvatarUrl(id) !== null;
  const choose = (from: "camera" | "library") => {
    setChoosing(false);
    void run(async () => {
      const uri = await pickAvatar(from);
      if (uri) await saveAvatar(uri);
    });
  };
  return (
    <>
      <Press accessibilityLabel="Change profile picture" disabled={busy} onPress={() => setChoosing(true)}>
        <Avatar id={id} name={name} diameter={sizes.avatar} streakDays={streakDays} />
        {busy ? <View style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center", borderRadius: radius.full, backgroundColor: colours.scrim }]}><ActivityIndicator color={colours.onPhoto} /></View> : null}
        <View style={{ position: "absolute", right: -space.hair, bottom: -space.hair, width: sizes.avatarBadge, height: sizes.avatarBadge, alignItems: "center", justifyContent: "center", borderRadius: radius.full, borderWidth: sizes.badgeRing, borderColor: colours.ground, backgroundColor: colours.brand }}>
          <Icon name="camera" size={icon.chip} colour="onBrand" />
        </View>
      </Press>
      {error ? <Txt kind="meta" colour="error" style={{ textAlign: "center" }}>{error}</Txt> : null}
      {choosing ? (
        <Sheet title="Profile picture" onClose={() => setChoosing(false)}>
          <Group>
            <GroupButton title="Take photo" onPress={() => choose("camera")} />
            <GroupButton title="Choose from library" onPress={() => choose("library")} />
            {has ? <GroupButton title="Remove photo" destructive onPress={() => {
              setChoosing(false);
              void run(removeAvatar);
            }} /> : null}
          </Group>
        </Sheet>
      ) : null}
    </>
  );
}
