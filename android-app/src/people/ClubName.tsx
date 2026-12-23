import { View } from "react-native";
import { Icon } from "@/design/Icon";
import { icon, space } from "@/design/tokens";
import { Txt } from "@/design/Txt";

export function ClubName({ club }: { club: { name: string; is_verified?: boolean | null } }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space.caption }}>
      <Txt kind="meta" colour="inkSecondary" numberOfLines={1} style={{ flexShrink: 1 }}>{club.name}</Txt>
      {club.is_verified ? <Icon name="verified" size={icon.badge} colour="verified" /> : null}
    </View>
  );
}
