import { View } from "react-native";
import { PrimaryButton, TextButton } from "@/design/Buttons";
import { Group } from "@/design/Grouped";
import { Icon } from "@/design/Icon";
import { Sheet } from "@/design/Sheet";
import { useColours } from "@/design/theme";
import { icon, radius, size, space } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { Avatar } from "@/people/Avatar";
import type { ClubCoach } from "./clubService";

type Props = { clubName: string; coaches: ClubCoach[]; action: string; onContinue: () => void; onCancel: () => void };

/** What a club's coaches will see, said before joining. */
export function CoachNotice({ clubName, coaches, action, onContinue, onCancel }: Props) {
  const colours = useColours();
  return (
    <Sheet onClose={onCancel}>
      <View style={{ alignItems: "center", gap: space.tight }}>
        <View style={{ width: size.avatarLarge, height: size.avatarLarge, borderRadius: radius.full, alignItems: "center", justifyContent: "center", backgroundColor: colours.brandSoft }}>
          <Icon name="eye" size={icon.feature} colour="brand" />
        </View>
        <Txt kind="name" accessibilityRole="header" style={{ textAlign: "center" }}>{`${clubName} has coaches`}</Txt>
        <Txt colour="inkSecondary" style={{ textAlign: "center" }}>
          Its coaches can see all your training in this club, even if your account is private: sessions, photos, tests, PBs, effort ratings and predictions, plus your age and bodyweight.
        </Txt>
      </View>
      <Group>
        {coaches.map((coach) => (
          <View key={coach.id} accessible accessibilityLabel={`${coach.name}, ${coach.detail}`} style={{ flexDirection: "row", alignItems: "center", gap: space.loose, padding: space.card, minHeight: size.listRow }}>
            <Avatar id={coach.id} name={coach.name} />
            <View style={{ flex: 1 }}>
              <Txt kind="row">{coach.name}</Txt>
              <Txt kind="meta" colour="inkSecondary">{coach.detail}</Txt>
            </View>
          </View>
        ))}
      </Group>
      <Txt kind="meta" colour="inkSecondary">Everyone else still sees only what your privacy settings allow.</Txt>
      <PrimaryButton title={action} onPress={onContinue} />
      <TextButton title="Not now" onPress={onCancel} />
    </Sheet>
  );
}
