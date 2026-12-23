import { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { messageFor } from "@web/auth/authService";
import { Icon } from "@/design/Icon";
import { Group, GroupField } from "@/design/Grouped";
import { Press } from "@/design/Press";
import { useColours } from "@/design/theme";
import { icon, radius, size, space } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { plural } from "@/lib/format";
import { getSupabase } from "@/lib/supabase";
import { crestOf, findClubs, POLICY_NAMES, type FoundClub } from "./clubService";

/** Search for a club and pick one. */
export function ClubPicker({ selected, onSelect }: { selected: FoundClub | null; onSelect: (club: FoundClub) => void }) {
  const colours = useColours();
  const [text, setText] = useState("");
  const [clubs, setClubs] = useState<FoundClub[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let gone = false;
    const timer = setTimeout(() => {
      findClubs(getSupabase(), text.trim()).then(
        (found) => {
          if (gone) return;
          setClubs(found);
          setError(null);
        },
        (e: unknown) => !gone && setError(messageFor(e)),
      );
    }, 300);
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [text]);
  return (
    <View style={{ gap: space.loose }}>
      <Group><GroupField placeholder="Search clubs" value={text} onChangeText={setText} autoCorrect={false} returnKeyType="search" /></Group>
      {error ? <Txt kind="meta" colour="error">{error}</Txt> : null}
      {!clubs && !error ? <ActivityIndicator color={colours.ink} /> : null}
      {clubs?.length === 0 ? <Txt kind="meta" colour="inkSecondary">No clubs match that name.</Txt> : null}
      <View style={{ gap: space.tight }}>
        {clubs?.map((club) => <ClubRow key={club.id} club={club} selected={club.id === selected?.id} onPress={() => onSelect(club)} />)}
      </View>
    </View>
  );
}

function ClubRow({ club, selected, onPress }: { club: FoundClub; selected: boolean; onPress: () => void }) {
  const colours = useColours();
  const facts = [plural(club.members, "member"), club.location, POLICY_NAMES[club.policy]].filter(Boolean).join(" · ");
  return (
    <Press accessibilityRole="radio" accessibilityState={{ checked: selected }} accessibilityLabel={`${club.name}, ${facts}`} onPress={onPress}
      style={{ flexDirection: "row", alignItems: "center", gap: space.loose, padding: space.gap, borderRadius: radius.input, borderWidth: 1, borderColor: selected ? colours.brand : colours.line, backgroundColor: selected ? colours.brandSoft : colours.card }}>
      <View style={{ width: size.tap, height: size.tap, borderRadius: radius.photoInset, alignItems: "center", justifyContent: "center", backgroundColor: colours.raised }}>
        <Txt kind="labelStrong" colour="brand" allowFontScaling={false}>{crestOf(club.name)}</Txt>
      </View>
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.caption }}>
          <Txt kind="heading" style={{ flexShrink: 1 }}>{club.name}</Txt>
          {club.isVerified ? <Icon name="verified" size={icon.small} colour="verified" /> : null}
        </View>
        <Txt kind="meta" colour="inkSecondary">{facts}</Txt>
      </View>
      <View style={{ width: icon.large }}>{selected ? <Icon name="checkCircle" size={icon.large} colour="brand" /> : null}</View>
    </Press>
  );
}
