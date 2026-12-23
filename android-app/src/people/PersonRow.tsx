import { router } from "expo-router";
import type { ReactNode } from "react";
import { View } from "react-native";
import { Icon } from "@/design/Icon";
import { Press } from "@/design/Press";
import { icon, size, space } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { Avatar } from "./Avatar";

type Props = { id: string; name: string; detail: string; isPrivate?: boolean; isVerified?: boolean; onPress?: () => void; label?: string; children?: ReactNode };

/** Someone on a list: tap them for their profile; what you can do about them sits on the right. */
export function PersonRow({ id, name, detail, isPrivate = false, isVerified = false, onPress, label, children }: Props) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space.tight, paddingRight: space.loose }}>
      <Press onPress={onPress ?? (() => router.push({ pathname: "/rower/[id]", params: { id } }))} accessibilityLabel={label ?? [name, isPrivate ? "private account" : null, detail].filter(Boolean).join(", ")}
        outer={{ flex: 1 }} style={{ flexDirection: "row", alignItems: "center", gap: space.gap, minHeight: size.listRow, paddingVertical: space.tight, paddingLeft: space.loose }}>
        <Avatar id={id} name={name} />
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.chip }}>
            <Txt kind="row" numberOfLines={1} style={{ flexShrink: 1 }}>{name}</Txt>
            {isPrivate ? <Icon name="lock" size={icon.badge} colour="inkSecondary" /> : null}
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.caption }}>
            <Txt kind="meta" colour="inkSecondary" numberOfLines={1} style={{ flexShrink: 1 }}>{detail}</Txt>
            {isVerified ? <Icon name="verified" size={icon.badge} colour="verified" /> : null}
          </View>
        </View>
      </Press>
      {children}
    </View>
  );
}
