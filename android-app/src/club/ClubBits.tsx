import { View } from "react-native";
import type { ClubDetails } from "@web/coach/club/clubService";
import { joinPolicyTag } from "@web/coach/rules/clubRole";
import { useColours } from "@/design/theme";
import { Icon } from "@/design/Icon";
import { icon, radius, size, space } from "@/design/tokens";
import { Txt } from "@/design/Txt";

const box = { borderRadius: radius.card, borderWidth: size.hairline, padding: space.card } as const;

export function ClubCard({ club, role, members }: { club: ClubDetails; role: string; members?: string }) {
  const colours = useColours();
  const tags = [members, club.location, joinPolicyTag(club.policy), club.focus].filter((tag): tag is string => Boolean(tag));
  return (
    <View style={[box, { gap: space.chip, borderColor: colours.cardEdge, backgroundColor: colours.card }]}>
      <Txt kind="labelStrong" colour="brand">{role}</Txt>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.chip }}>
        <Txt kind="name" accessibilityRole="header" style={{ flexShrink: 1 }}>{club.name}</Txt>
        {club.isVerified ? <View accessible accessibilityLabel="Verified club"><Icon name="verified" size={icon.regular} colour="verified" /></View> : null}
      </View>
      {club.description ? <Txt colour="inkSecondary">{club.description}</Txt> : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.chip }}>
        {tags.map((tag) => (
          <View key={tag} style={{ paddingHorizontal: space.gap, paddingVertical: space.caption, borderRadius: radius.full, backgroundColor: colours.raised }}>
            <Txt kind="label" colour="inkSecondary">{tag}</Txt>
          </View>
        ))}
      </View>
    </View>
  );
}

/** A card saying there is nothing in a list. */
export function EmptyCard({ children }: { children: string }) {
  const colours = useColours();
  return <View style={[box, { borderColor: colours.cardEdge, backgroundColor: colours.card }]}><Txt colour="inkSecondary">{children}</Txt></View>;
}
