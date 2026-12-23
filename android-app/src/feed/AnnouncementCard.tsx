import { useState } from "react";
import { View } from "react-native";
import { Icon } from "@/design/Icon";
import { Press } from "@/design/Press";
import { useColours } from "@/design/theme";
import { icon, radius, size, space } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { clock, dayLabel, postedDay } from "@/lib/dates";
import { capitalised } from "@/lib/format";
import type { Announcement } from "./feedService";

export function AnnouncementCard({ announcement }: { announcement: Announcement }) {
  const colours = useColours();
  const [open, setOpen] = useState(false);
  const day = postedDay(new Date(announcement.created_at));
  const posted = announcement.author ? `${announcement.author} · ${day}` : capitalised(day);
  const until = new Date(announcement.expires_at);
  return (
    <View style={{ gap: space.loose, paddingHorizontal: space.card, paddingVertical: space.loose, borderRadius: radius.feedInner, borderWidth: size.hairline, borderColor: colours.cardEdge, backgroundColor: colours.card }}>
      <Press accessibilityLabel={`${announcement.heading}. ${posted}`} accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={{ flexDirection: "row", alignItems: "center", gap: space.loose }}>
        <View style={{ width: size.rowIcon, height: size.rowIcon, borderRadius: radius.feedInset, alignItems: "center", justifyContent: "center", backgroundColor: colours.brandSoft }}>
          <Icon name="megaphone" colour="brand" />
        </View>
        <View style={{ flex: 1 }}>
          <Txt kind="row">{announcement.heading}</Txt>
          <Txt kind="label" colour="inkSecondary">{posted}</Txt>
        </View>
        <View style={{ transform: [{ rotate: open ? "180deg" : "0deg" }] }}><Icon name="chevronDown" size={icon.small} colour="inkSecondary" /></View>
      </Press>
      {open ? (
        <>
          {announcement.message ? <Txt kind="body">{announcement.message}</Txt> : null}
          <Txt kind="label" colour="inkSecondary">{`On the Feed until ${dayLabel(until)}, ${clock(until)}`}</Txt>
        </>
      ) : null}
    </View>
  );
}
