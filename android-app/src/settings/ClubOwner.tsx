import { useCallback, useState } from "react";
import { ActivityIndicator } from "react-native";
import { applyForVerification, verificationStatus, type ClubDetails, type Verification } from "@web/coach/club/clubService";
import { maxLength, problem, takenMessage, tidied } from "@web/coach/rules/clubNameRules";
import { useAction } from "@/auth/useAction";
import { clubChanged, loadMembership } from "@/club/membership";
import { useNameTaken } from "@/club/useClubName";
import { PrimaryButton, TextButton } from "@/design/Buttons";
import { Group, GroupField, GroupNote, GroupRow } from "@/design/Grouped";
import { Hint } from "@/design/Hint";
import { goBack, Page } from "@/design/Page";
import { useColours } from "@/design/theme";
import { Txt } from "@/design/Txt";
import { getSupabase, rowsOf } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import { ClubName } from "@/people/ClubName";

const NOTE_LENGTH = 500;

async function load() {
  const { club } = await loadMembership();
  if (!club) throw new Error("You’re not in a club.");
  return { club, status: await verificationStatus(getSupabase()) };
}

function useMyClub(title: string) {
  const colours = useColours();
  const { data, error } = useLoad(useCallback(load, []));
  return { data, waiting: <Page title={title}>{error ? <Txt colour="error">{error}</Txt> : <ActivityIndicator color={colours.ink} />}</Page> };
}

export function EditClubName() {
  const { data, waiting } = useMyClub("Club name");
  return data ? <NameForm club={data.club} /> : waiting;
}

function NameForm({ club }: { club: ClubDetails }) {
  const [name, setName] = useState(club.name);
  const taken = useNameTaken(name, club.id);
  const { busy, error, run } = useAction();
  const save = () => run(async () => {
    rowsOf(await getSupabase().rpc("rename_club", { p_name: tidied(name) }));
    clubChanged();
    goBack();
  });
  return (
    <Page title="Club name" action={<TextButton title="Save" busy={busy} disabled={problem(name) !== null || taken || tidied(name) === club.name} onPress={() => void save()} />}>
      <Group><GroupField label="Name" placeholder="Your club name" value={name} onChangeText={setName} maxLength={maxLength} autoCapitalize="words" /></Group>
      {taken ? <GroupNote error>{takenMessage(name)}</GroupNote> : null}
      {error ? <GroupNote error>{error}</GroupNote> : null}
      <Hint>Everyone sees the new name straight away: on the club, in search and beside every member.</Hint>
    </Page>
  );
}

const TITLES: Record<Verification, string> = { none: "Not verified", pending: "Waiting to be checked", declined: "Not approved", verified: "Verified" };
const explain = (status: Verification, club: string): string => ({
  none: "Verified clubs show a tag beside their name everywhere it appears, so people joining know it’s the real club.",
  pending: "We’ve got your application. The tag appears by itself once it’s approved.",
  declined: "We couldn’t confirm the club this time. You can add more detail and apply again.",
  verified: `The tag shows beside ${club} in search, on the club and on every member’s profile.`,
})[status];

export function ClubVerification() {
  const { data, waiting } = useMyClub("Verification");
  return data ? <VerificationForm club={data.club} start={data.status} /> : waiting;
}

function VerificationForm({ club, start }: { club: ClubDetails; start: Verification }) {
  const [status, setStatus] = useState(start);
  const [message, setMessage] = useState("");
  const { busy, error, run } = useAction();
  const canApply = status === "none" || status === "declined";
  const apply = () => run(async () => {
    await applyForVerification(getSupabase(), message);
    setStatus("pending");
    clubChanged();
  });
  return (
    <Page title="Verification">
      <Group footer={explain(status, club.name)}>
        <GroupRow label="Club"><ClubName club={{ name: club.name, is_verified: status === "verified" }} kind="detail" /></GroupRow>
        <GroupRow label="Status"><Txt colour={status === "verified" ? "success" : "inkSecondary"}>{TITLES[status]}</Txt></GroupRow>
      </Group>
      {canApply ? (
        <>
          <Group header="A note for us · optional"><GroupField placeholder="Your club’s website, British Rowing code, or your role" value={message} onChangeText={setMessage} maxLength={NOTE_LENGTH} multiline /></Group>
          <Hint>We check that the club is real and that you run it, then add the tag. It usually takes a few days.</Hint>
          <PrimaryButton title={status === "declined" ? "Apply again" : "Apply for verification"} busy={busy} onPress={() => void apply()} />
        </>
      ) : null}
      {error ? <GroupNote error>{error}</GroupNote> : null}
    </Page>
  );
}
