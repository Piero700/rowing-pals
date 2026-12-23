import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { useAction } from "@/auth/useAction";
import { GlassButton, PrimaryButton, TextButton } from "@/design/Buttons";
import { Group, GroupButton } from "@/design/Grouped";
import { Icon } from "@/design/Icon";
import { Press } from "@/design/Press";
import { Sheet } from "@/design/Sheet";
import { useColours } from "@/design/theme";
import { icon, profile as sizes, radius, size, space } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { useAvatarUrl } from "@/lib/avatars";
import { capitalised } from "@/lib/format";
import { getSupabase } from "@/lib/supabase";
import { Avatar } from "@/people/Avatar";
import { ClubName } from "@/people/ClubName";
import { followLabel } from "@/people/FollowPill";
import { follow, unfollow } from "@/people/follows";
import { pickAvatar, removeAvatar, saveAvatar } from "./avatarService";
import type { Profile } from "./profileService";

/** Who it is: picture, name, club, then following. */
export function ProfileHead({ profile, asMine, onChanged }: { profile: Profile; asMine: boolean; onChanged: () => Promise<void> }) {
  const { stats } = profile;
  const level = asMine && profile.isRower && profile.category ? capitalised(profile.category) : null;
  return (
    <View style={{ alignItems: "center", gap: space.caption, paddingTop: space.tight }}>
      {asMine ? <MyPicture profile={profile} /> : <Avatar id={profile.id} name={profile.name} diameter={sizes.avatar} streakDays={stats?.streak ?? 0} />}
      <Txt kind="name" accessibilityRole="header" style={{ marginTop: space.chip, textAlign: "center" }}>{profile.name}</Txt>
      {profile.username ? <Txt kind="meta" colour="inkSecondary">{`@${profile.username}`}</Txt> : null}
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.caption }}>
        <ClubName club={profile.club ?? { name: "No club" }} />
        {level ? <Txt kind="meta" colour="inkSecondary">{`· ${level}`}</Txt> : null}
      </View>
      {asMine ? null : <Txt kind="meta" colour="inkSecondary">{profile.isPrivate ? "Private profile" : "Public profile"}</Txt>}
      {asMine ? null : <FollowRow profile={profile} onChanged={onChanged} />}
      {stats ? (
        <View style={{ flexDirection: "row", gap: space.chip }}>
          <Count value={stats.followers} label="Followers" list="followers" id={profile.id} />
          <Count value={stats.following} label="Following" list="following" id={profile.id} />
        </View>
      ) : null}
      {asMine ? <TextButton title="Find rowers" onPress={() => router.push("/people")} /> : null}
      {asMine && profile.requests > 0 ? (
        <View style={{ alignSelf: "stretch" }}><GlassButton title={`Follow requests · ${profile.requests}`} onPress={() => router.push("/people/requests")} /></View>
      ) : null}
    </View>
  );
}

function Count({ value, label, list, id }: { value: number; label: string; list: "followers" | "following"; id: string }) {
  return (
    <Press accessibilityLabel={`${value} ${label}`} onPress={() => router.push({ pathname: "/people/[list]", params: { list, id } })} style={{ alignItems: "center", minHeight: size.tap, paddingHorizontal: space.card, paddingVertical: space.caption }}>
      <Txt kind="heading">{String(value)}</Txt>
      <Txt kind="meta" colour="inkSecondary">{label}</Txt>
    </Press>
  );
}

function FollowRow({ profile, onChanged }: { profile: Profile; onChanged: () => Promise<void> }) {
  const { busy, error, run } = useAction();
  const press = () => void run(async () => {
    if (profile.follow === "none") await follow(getSupabase(), profile.id);
    else await unfollow(getSupabase(), profile.id);
    await onChanged();
  });
  const Button = profile.follow === "none" ? PrimaryButton : GlassButton;
  return (
    <View style={{ alignSelf: "stretch", gap: space.tight, marginTop: space.tight }}>
      <Button title={followLabel(profile.follow, profile.followsYou)} busy={busy} onPress={press} />
      {error ? <Txt kind="meta" colour="error">{error}</Txt> : null}
    </View>
  );
}

function MyPicture({ profile }: { profile: Profile }) {
  const colours = useColours();
  const [choosing, setChoosing] = useState(false);
  const { busy, error, run } = useAction();
  const has = useAvatarUrl(profile.id) !== null;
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
        <Avatar id={profile.id} name={profile.name} diameter={sizes.avatar} streakDays={profile.stats?.streak ?? 0} />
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
