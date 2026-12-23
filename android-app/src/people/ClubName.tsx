import { View } from "react-native";
import { Icon } from "@/design/Icon";
import { icon, space, type TypeName } from "@/design/tokens";
import { Txt } from "@/design/Txt";

export function ClubName({ club, kind = "meta" }: { club: { name: string; is_verified?: boolean | null }; kind?: TypeName }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space.caption }}>
      <Txt kind={kind} colour="inkSecondary" numberOfLines={1} style={{ flexShrink: 1 }}>{club.name}</Txt>
      {club.is_verified ? <Icon name="verified" size={icon.badge} colour="verified" /> : null}
    </View>
  );
}
