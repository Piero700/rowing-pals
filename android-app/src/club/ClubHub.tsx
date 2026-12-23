import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { leaveClub } from "@web/coach/club/clubService";
import { canManageMembers, clubRoleLabel } from "@web/coach/rules/clubRole";
import { cancelRequest, joinClub } from "@web/setup/setupService";
import { useAction } from "@/auth/useAction";
import { GlassButton, PrimaryButton, RowButton, TextButton } from "@/design/Buttons";
import { Group, GroupButton, GroupLink } from "@/design/Grouped";
import { Hint } from "@/design/Hint";
import { Icon } from "@/design/Icon";
import { goBack, Page } from "@/design/Page";
import { useColours } from "@/design/theme";
import { icon, space } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { plural } from "@/lib/format";
import { getSupabase, rowsOf } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import { PersonRow } from "@/people/PersonRow";
import { Confirm } from "@/shell/Confirm";
import { ClubCard, EmptyCard } from "./ClubBits";
import { clubChanged, coachLine, crewLine, loadMembership, type ClubName, type JoinRequest, type Membership } from "./membership";
import { useClubUpdates } from "./useClubUpdates";
import { useCoachNotice } from "./useCoachNotice";

/** Your club and who's in it, or the ways into one. */
export function ClubHub() {
  const colours = useColours();
  const { data, error, reload } = useLoad(loadMembership);
  useClubUpdates(reload);
  return (
    <Page title="Your crew" onRefresh={reload}>
      {!data && !error ? <ActivityIndicator color={colours.ink} /> : null}
      {error ? <Txt kind="meta" colour="error">{error}</Txt> : null}
      {data ? (data.club ? <InClub membership={data} /> : <WithoutClub membership={data} reload={reload} />) : null}
    </Page>
  );
}

function InClub({ membership: { me, role, club, members } }: { membership: Membership }) {
  const [leaving, setLeaving] = useState(false);
  if (!club) return null;
  const mine = members.find((person) => person.id === me);
  const coaches = members.filter((person) => person.isCoach).sort((a, b) => Number(b.id === me) - Number(a.id === me));
  const crew = members.filter((person) => person.id !== me && person.isRower);
  const title = role === "member" ? "You’re a member" : `You’re the ${clubRoleLabel(role).toLowerCase()}`;
  return (
    <>
      <ClubCard club={club} role={mine?.isCoach ? `${title} · Coach` : title} members={plural(members.length, "member")} />
      {canManageMembers(role) ? <Group><GroupLink label="Manage club" onPress={() => router.push("/club/manage")} /></Group> : null}
      {coaches.length > 0 ? (
        <Group header={`Coaches · ${coaches.length}`}>
          {coaches.map((person) => <PersonRow key={person.id} id={person.id} name={person.displayName} detail={person.id === me ? `You · ${coachLine(person)}` : coachLine(person)} />)}
        </Group>
      ) : null}
      {crew.length > 0 ? (
        <Group header={`Crewmates · ${crew.length}`}>
          {crew.map((person) => <PersonRow key={person.id} id={person.id} name={person.displayName} detail={crewLine(person)} />)}
        </Group>
      ) : <EmptyCard>Nobody else is in the club yet.</EmptyCard>}
      {coaches.length > 0 ? <Hint>Coaches who don’t row never appear in Crewmates or on any leaderboard.</Hint> : null}
      {role === "owner" ? (
        <Hint>You own this club. To leave it or start another, hand it over to another member or delete it in Manage club.</Hint>
      ) : (
        <Group>
          <GroupLink label="Create your own club" onPress={() => router.push("/club/create")} />
          <GroupButton title="Leave club" destructive onPress={() => setLeaving(true)} />
        </Group>
      )}
      {leaving ? (
        <Confirm title={`Leave ${club.name}?`} body="Your sessions, metres and PBs stay yours. You can join a club again any time." action="Leave" onClose={() => setLeaving(false)}
          onConfirm={async () => {
            await leaveClub(getSupabase());
            setLeaving(false);
            clubChanged();
          }} />
      ) : null}
    </>
  );
}

function WithoutClub({ membership: { request, invitations }, reload }: { membership: Membership; reload: () => Promise<void> }) {
  const { busy, error, run } = useAction();
  const notice = useCoachNotice();
  const change = (action: () => Promise<unknown>) => run(async () => {
    await action();
    clubChanged();
  });
  const respond = (club: ClubName, accept: boolean) => change(async () => rowsOf(await getSupabase().rpc("respond_club_invite", { p_club: club.id, p_accept: accept })));
  return (
    <>
      <View style={{ gap: space.caption }}>
        <Txt kind="name" accessibilityRole="header">No club yet</Txt>
        <Hint kind="meta">Join an existing crew, start your own, or row independently.</Hint>
      </View>
      {error ? <Txt kind="meta" colour="error" accessibilityLiveRegion="polite">{error}</Txt> : null}
      {request ? <RequestCard request={request} busy={busy} onAgain={() => void change(() => joinClub(getSupabase(), request.club.id))} onCancel={() => void change(() => cancelRequest(getSupabase()))} onRefresh={() => void run(reload)} /> : null}
      {invitations.length > 0 ? (
        <Group header="Invitations">
          {invitations.map((club) => (
            <View key={club.id} style={{ flexDirection: "row", alignItems: "center", gap: space.tight, padding: space.loose }}>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: space.caption }}>
                  <Txt kind="row" style={{ flexShrink: 1 }}>{club.name}</Txt>
                  {club.is_verified ? <Icon name="verified" size={icon.badge} colour="verified" /> : null}
                </View>
                <Txt kind="meta" colour="inkSecondary">invited you to join</Txt>
              </View>
              <RowButton title="Decline" prominent={false} disabled={busy} label={`Decline ${club.name}`} onPress={() => void respond(club, false)} />
              <RowButton title="Join" disabled={busy} label={`Join ${club.name}`} onPress={() => void run(() => notice.ask(club, `Join ${club.name}`, () => void respond(club, true)))} />
            </View>
          ))}
        </Group>
      ) : null}
      <View style={{ gap: space.loose }}>
        <PrimaryButton title="Find a club to join" onPress={() => router.push("/club/find")} />
        <GlassButton title="Create a club" onPress={() => router.push("/club/create")} />
        <TextButton title="Continue without a club" onPress={goBack} />
      </View>
      {notice.sheet}
    </>
  );
}

function RequestCard({ request: { club, isDeclined }, busy, onAgain, onCancel, onRefresh }: { request: JoinRequest; busy: boolean; onAgain: () => void; onCancel: () => void; onRefresh: () => void }) {
  return (
    <Group>
      <View style={{ gap: space.gap, padding: space.card }}>
        <View style={{ gap: space.hair }}>
          <Txt kind="row">{isDeclined ? `You weren’t accepted to ${club.name}` : `Request sent to ${club.name}`}</Txt>
          <Txt kind="meta" colour="inkSecondary">{isDeclined ? "An admin declined your request. You can ask again, or find another club." : "You’ll join as soon as an admin accepts. This page updates by itself."}</Txt>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.screen }}>
          {isDeclined ? <RowButton title="Request again" disabled={busy} onPress={onAgain} /> : <TextButton title="Refresh" disabled={busy} onPress={onRefresh} />}
          <TextButton title={isDeclined ? "Dismiss" : "Cancel request"} disabled={busy} onPress={onCancel} />
        </View>
      </View>
    </Group>
  );
}
