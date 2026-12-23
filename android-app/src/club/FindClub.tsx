import { router } from "expo-router";
import { useRef, useState } from "react";
import { View } from "react-native";
import { joinClub, joinWithCode } from "@web/setup/setupService";
import { useAction } from "@/auth/useAction";
import { PrimaryButton, TextButton } from "@/design/Buttons";
import { Hint } from "@/design/Hint";
import { goBack, Page } from "@/design/Page";
import { size, space } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { getSupabase } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import { ClubPicker } from "@/onboarding/ClubPicker";
import type { FoundClub } from "@/onboarding/clubService";
import { InviteCodeSheet } from "./InviteCodeSheet";
import { clubChanged, loadMembership, type JoinRequest } from "./membership";
import { useClubUpdates } from "./useClubUpdates";
import { useCoachNotice } from "./useCoachNotice";

function actionFor(club: FoundClub | null, request: JoinRequest | null): string {
  if (!club) return "Choose a club";
  if (request?.club.id === club.id) return request.isDeclined ? "Request again" : "Requested";
  return club.policy === "open" ? `Join ${club.name}` : club.policy === "approval" ? `Request to join ${club.name}` : "Invitation only: use a code";
}

/** Joining a club after setup. */
export function FindClub() {
  const [club, setClub] = useState<FoundClub | null>(null);
  const [askingCode, setAskingCode] = useState(false);
  const { data, reload } = useLoad(loadMembership);
  const { busy, error, setError, run } = useAction();
  const notice = useCoachNotice();
  const isDone = useRef(false);
  // Someone accepted, or made a club of their own, while this was open: there's nothing left to find.
  useClubUpdates(async () => {
    const fresh = await loadMembership().catch(() => null);
    if (isDone.current) return;
    if (!fresh?.club || data?.club) return reload();
    isDone.current = true;
    goBack();
  });
  const request = data?.request ?? null;
  const waiting = club !== null && request?.club.id === club.id && !request.isDeclined;
  const join = (chosen: FoundClub) => run(async () => {
    const outcome = await joinClub(getSupabase(), chosen.id);
    if (outcome === "invite_only") throw new Error(`${chosen.name} is invitation only. Ask an admin for the club’s code.`);
    clubChanged();
  });
  const action = actionFor(club, request);
  return (
    <Page title="Your club" footer={(
      <View style={{ width: "100%", maxWidth: size.formMax, alignSelf: "center", padding: space.screen }}>
        <PrimaryButton title={action} busy={busy} disabled={!club || club.policy === "invite" || waiting} onPress={() => club && void run(() => notice.ask(club, action, () => void join(club)))} />
      </View>
    )}>
      <View style={{ gap: space.caption }}>
        <Txt kind="name" accessibilityRole="header">Find your club</Txt>
        <Hint kind="meta">Your club powers your feed and team rankings.</Hint>
      </View>
      {request ? (
        <View style={{ gap: space.hair }}>
          <Txt kind="row">{request.isDeclined ? `You weren’t accepted to ${request.club.name}` : `Request sent to ${request.club.name}`}</Txt>
          <Txt kind="meta" colour="inkSecondary">{request.isDeclined ? "Choose it again to ask again, or pick another club." : "Waiting for an admin to accept you. This page updates by itself."}</Txt>
        </View>
      ) : null}
      {error ? <Txt kind="meta" colour="error" accessibilityLiveRegion="polite">{error}</Txt> : null}
      <ClubPicker selected={club} onSelect={(chosen) => {
        setClub(chosen);
        setError(null);
      }} />
      <View>
        <TextButton title="Have an invite code?" onPress={() => setAskingCode(true)} />
        <TextButton title="Create a club" onPress={() => router.push("/club/create")} />
      </View>
      {notice.sheet}
      {askingCode ? <InviteCodeSheet onClose={() => setAskingCode(false)} onFound={async (found, code) => {
        await notice.ask(found, `Join ${found.name}`, () => void run(async () => {
          await joinWithCode(getSupabase(), code);
          clubChanged();
        }));
        setAskingCode(false);
      }} /> : null}
    </Page>
  );
}
