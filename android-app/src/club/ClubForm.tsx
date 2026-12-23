import { useState } from "react";
import { ActivityIndicator } from "react-native";
import { clubFocusChoices, createClub, joinPolicyChoices, policyNote, updateClub, type ClubDetails, type JoinPolicy } from "@web/coach/club/clubService";
import { maxLength, problem, takenMessage, tidied } from "@web/coach/rules/clubNameRules";
import { useAction } from "@/auth/useAction";
import { TextButton } from "@/design/Buttons";
import { Group, GroupField, GroupLink, GroupNote } from "@/design/Grouped";
import { Hint } from "@/design/Hint";
import { goBack, Page } from "@/design/Page";
import { OptionSheet } from "@/design/Select";
import { useColours } from "@/design/theme";
import { Txt } from "@/design/Txt";
import { getSupabase } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import { clubChanged, loadMembership } from "./membership";
import { useNameTaken } from "./useClubName";

const LONGEST_PLACE = 80;
const LONGEST_DESCRIPTION = 400;

export function CreateClub() {
  const { data } = useLoad(loadMembership);
  return <Form club={null} leaving={data?.club?.name ?? null} />;
}

export function EditClub() {
  const colours = useColours();
  const { data, error } = useLoad(loadMembership);
  if (data?.club) return <Form club={data.club} leaving={null} />;
  return <Page title="Edit club">{error ? <Txt colour="error">{error}</Txt> : <ActivityIndicator color={colours.ink} />}</Page>;
}

function Form({ club, leaving }: { club: ClubDetails | null; leaving: string | null }) {
  const [name, setName] = useState(club?.name ?? "");
  const [location, setLocation] = useState(club?.location ?? "");
  const [description, setDescription] = useState(club?.description ?? "");
  const [policy, setPolicy] = useState<JoinPolicy>(club?.policy ?? "approval");
  const [focus, setFocus] = useState(club?.focus ?? clubFocusChoices[0]);
  const [choosing, setChoosing] = useState<"policy" | "focus" | null>(null);
  const taken = useNameTaken(name, club?.id);
  const { busy, error, run } = useAction();
  const save = () => run(async () => {
    const details = { name: tidied(name), description, location, policy, focus };
    if (club) await updateClub(getSupabase(), details);
    else await createClub(getSupabase(), details);
    clubChanged();
    goBack();
  });
  return (
    <Page title={club ? "Edit club" : "Create a club"} action={<TextButton title={club ? "Save" : "Create"} busy={busy} disabled={problem(name) !== null || taken} onPress={() => void save()} />}>
      {club ? null : <Txt kind="meta" colour="inkSecondary">{`Start your crew. You’ll become the club owner.${leaving ? ` Creating this club will switch your membership from ${leaving}.` : ""}`}</Txt>}
      <Group>
        <GroupField label="Club name" placeholder="Your club name" value={name} onChangeText={setName} maxLength={maxLength} autoCapitalize="words" />
        <GroupField label="Location" placeholder="City or online" value={location} onChangeText={setLocation} maxLength={LONGEST_PLACE} autoCapitalize="words" />
        <GroupLink label="Who can join" value={joinPolicyChoices.find((choice) => choice.value === policy)?.label} onPress={() => setChoosing("policy")} />
        <GroupLink label="Club focus" value={focus} onPress={() => setChoosing("focus")} />
        <GroupField placeholder="Description: what brings your crew together?" value={description} onChangeText={setDescription} maxLength={LONGEST_DESCRIPTION} multiline />
      </Group>
      <Hint>{policyNote(policy)}</Hint>
      {taken ? <GroupNote error>{takenMessage(name)}</GroupNote> : null}
      {error ? <GroupNote error>{error}</GroupNote> : null}
      {choosing === "policy" ? <OptionSheet title="Who can join" value={policy} options={joinPolicyChoices.map(({ value, label }) => ({ value, name: label }))} onChange={setPolicy} onClose={() => setChoosing(null)} /> : null}
      {choosing === "focus" ? <OptionSheet title="Club focus" value={focus} options={clubFocusChoices.map((value) => ({ value: value as string, name: value }))} onChange={setFocus} onClose={() => setChoosing(null)} /> : null}
    </Page>
  );
}
