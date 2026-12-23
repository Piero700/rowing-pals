import { useState } from "react";
import { View } from "react-native";
import { removeClubMember, setClubCoach, setClubRole, type ClubPerson } from "@web/coach/club/clubService";
import { assignableRoles, canMakeCoach, canRemove, clubRoleLabel, type ClubRole } from "@web/coach/rules/clubRole";
import { DestructiveButton, PrimaryButton, TextButton } from "@/design/Buttons";
import { Group, GroupToggle } from "@/design/Grouped";
import { Segmented } from "@/design/Segmented";
import { Sheet } from "@/design/Sheet";
import { size, space } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { getSupabase } from "@/lib/supabase";
import { Avatar } from "@/people/Avatar";
import { Confirm } from "@/shell/Confirm";
import { clubChanged, levelOf } from "./membership";

type Props = { person: ClubPerson; myRole: ClubRole; isMe: boolean; change: (action: () => Promise<void>) => Promise<void>; onClose: () => void };

/** One member: their role, whether they coach, and removing them. Nothing changes until Save. */
export function MemberSheet({ person, myRole, isMe, change, onClose }: Props) {
  const [role, setRole] = useState(person.role);
  const [isCoach, setIsCoach] = useState(person.isCoach);
  const [removing, setRemoving] = useState(false);
  const roles = isMe ? [] : assignableRoles(myRole, person.role);
  const client = getSupabase();
  const joined = person.clubJoinedAt ? new Date(person.clubJoinedAt).toLocaleDateString("en-GB", { month: "short", year: "numeric" }) : null;
  const save = () => {
    onClose();
    if (role === person.role && isCoach === person.isCoach) return;
    void change(async () => {
      if (role !== person.role) await setClubRole(client, person.id, role);
      if (isCoach !== person.isCoach) await setClubCoach(client, person.id, isCoach);
    });
  };
  if (removing) {
    return (
      <Confirm title={`Remove ${person.displayName}?`} body="Their sessions, metres and PBs stay theirs. They can ask to join again." action="Remove" onClose={() => setRemoving(false)}
        onConfirm={async () => {
          await removeClubMember(client, person.id);
          clubChanged();
          onClose();
        }} />
    );
  }
  return (
    <Sheet onClose={onClose}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.loose }}>
        <Avatar id={person.id} name={person.displayName} diameter={size.box} />
        <View style={{ flex: 1 }}>
          <Txt kind="name" accessibilityRole="header">{person.displayName}</Txt>
          <Txt kind="meta" colour="inkSecondary">{[levelOf(person), joined ? `joined ${joined}` : null].filter(Boolean).join(" · ")}</Txt>
        </View>
      </View>
      {roles.length > 0 ? (
        <View style={{ gap: space.chip }}>
          <Txt kind="section" colour="inkSecondary">Club role</Txt>
          <Segmented label="Club role" options={roles.map(clubRoleLabel)} selected={roles.indexOf(role)} onSelect={(index) => setRole(roles[index])} />
          <Txt kind="label" colour="inkSecondary">Admins answer join requests and invite members. Co-owners also change roles and edit the club.</Txt>
        </View>
      ) : null}
      {canMakeCoach(myRole) ? (
        <Group header="Coaching" footer="Coaching is separate from club roles: being a coach adds no member-management powers, and being an admin adds no coaching powers.">
          <GroupToggle label="Make coach" detail="Sees every member’s training, sets workouts and takes attendance." value={isCoach} onChange={setIsCoach} />
        </Group>
      ) : null}
      <PrimaryButton title="Save" disabled={role === person.role && isCoach === person.isCoach} onPress={save} />
      {!isMe && canRemove(myRole, person.role) ? <DestructiveButton title="Remove from club" onPress={() => setRemoving(true)} /> : null}
      <TextButton title="Cancel" onPress={onClose} />
    </Sheet>
  );
}
