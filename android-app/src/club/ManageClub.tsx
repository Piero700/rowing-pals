import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Share, View } from "react-native";
import { clubInviteCode, deleteClub, inviteCodeMessage, inviteRower, leaveClub, loadInvitations, loadJoinRequests, respondToJoinRequest, transferClubOwnership, withdrawInvitation, type ClubDetails, type ClubInvitation, type ClubPerson } from "@web/coach/club/clubService";
import { assignableRoles, canEditClub, canMakeCoach, canManageMembers, canRemove, clubRoleLabel, type ClubRole } from "@web/coach/rules/clubRole";
import { useAction } from "@/auth/useAction";
import { GlassButton, PrimaryButton, RowButton, TextButton } from "@/design/Buttons";
import { Group, GroupButton, GroupLink } from "@/design/Grouped";
import { goBack, Page } from "@/design/Page";
import { OptionSheet } from "@/design/Select";
import { Sheet } from "@/design/Sheet";
import { useColours } from "@/design/theme";
import { space } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { capitalised } from "@/lib/format";
import { getSupabase } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import { PersonRow } from "@/people/PersonRow";
import { Confirm } from "@/shell/Confirm";
import { ClubCard, EmptyCard } from "./ClubBits";
import { MemberSheet } from "./MemberSheet";
import { clubChanged, loadMembership, type Membership } from "./membership";
import { useClubUpdates } from "./useClubUpdates";

type Managed = Membership & { requests: ClubPerson[]; invited: ClubInvitation[]; code: string | null };

async function loadManaged(): Promise<Managed> {
  const membership = await loadMembership();
  if (!membership.club || !canManageMembers(membership.role)) return { ...membership, requests: [], invited: [], code: null };
  const client = getSupabase();
  const [requests, invited, code] = await Promise.all([loadJoinRequests(client, membership.club.id), loadInvitations(client, membership.club.id), clubInviteCode(client).catch(() => null)]);
  return { ...membership, requests, invited, code };
}
const youAre = (role: ClubRole) => (role === "owner" ? "You are the owner" : `You are ${role === "admin" ? "an" : "a"} ${clubRoleLabel(role).toLowerCase()}`);

/** For admins, co-owners and the owner: who's in, who's asking, and the club itself. */
export function ManageClub() {
  const colours = useColours();
  const { data, error, reload } = useLoad(loadManaged);
  const { busy, error: failed, run } = useAction();
  useClubUpdates(reload);
  const club = data?.club;
  const change = (action: () => Promise<void>) => run(async () => {
    await action();
    clubChanged();
  });
  const problem = failed ?? error;
  return (
    <Page title="Manage club" onRefresh={reload}>
      {problem ? <Txt kind="meta" colour="error" accessibilityLiveRegion="polite">{problem}</Txt> : null}
      {!data && !error ? <ActivityIndicator color={colours.ink} /> : null}
      {data && !(club && canManageMembers(data.role)) ? <Txt colour="inkSecondary">Only admins, co-owners and the owner can manage the club.</Txt> : null}
      {data && club && canManageMembers(data.role) ? (
        <>
          <ClubCard club={club} role={youAre(data.role)} />
          {canEditClub(data.role) ? (
            <Group>
              <GroupLink label="Edit club" onPress={() => router.push("/club/edit")} />
              <GroupLink label="Squads" onPress={() => router.push("/club/squads")} />
            </Group>
          ) : null}
          <Requests people={data.requests} busy={busy} onAnswer={(person, accept) => void change(() => respondToJoinRequest(getSupabase(), person.id, accept))} />
          <Invite club={club} code={data.code} invited={data.invited} busy={busy} change={change} />
          <Members data={data} change={change} />
          <Ownership club={club} data={data} />
        </>
      ) : null}
    </Page>
  );
}

function Requests({ people, busy, onAnswer }: { people: ClubPerson[]; busy: boolean; onAnswer: (person: ClubPerson, accept: boolean) => void }) {
  const header = `Join requests · ${people.length}`;
  if (people.length === 0) return <View style={{ gap: space.chip }}><Title>{header}</Title><EmptyCard>No pending requests.</EmptyCard></View>;
  return (
    <Group header={header}>
      {people.map((person) => (
        <PersonRow key={person.id} id={person.id} name={person.displayName} detail={capitalised(person.category)}>
          <RowButton title="Decline" prominent={false} disabled={busy} label={`Decline ${person.displayName}`} onPress={() => onAnswer(person, false)} />
          <RowButton title="Accept" disabled={busy} label={`Accept ${person.displayName}`} onPress={() => onAnswer(person, true)} />
        </PersonRow>
      ))}
    </Group>
  );
}

function Title({ children }: { children: string }) {
  return <Txt kind="section" colour="inkSecondary" accessibilityRole="header" style={{ paddingHorizontal: space.card }}>{children}</Txt>;
}

type Change = (action: () => Promise<void>) => Promise<void>;

function Invite({ club, code, invited, busy, change }: { club: ClubDetails; code: string | null; invited: ClubInvitation[]; busy: boolean; change: Change }) {
  const [renewing, setRenewing] = useState(false);
  const client = getSupabase();
  return (
    <>
      <View style={{ gap: space.loose }}>
        <Title>Invite</Title>
        <GlassButton title="Invite a rower" onPress={() => router.push("/club/invite")} />
        {code ? (
          <Group>
            <View style={{ flexDirection: "row", alignItems: "center", gap: space.screen, padding: space.card }}>
              <View style={{ flex: 1 }}>
                <Txt kind="meta" colour="inkSecondary">Invite code</Txt>
                <Txt kind="name" selectable>{code}</Txt>
              </View>
              <TextButton title="New" label="Make a new invite code" disabled={busy} onPress={() => setRenewing(true)} />
              <RowButton title="Share" label="Share the invite code" onPress={() => void Share.share({ message: inviteCodeMessage(club.name, code) }).catch(() => undefined)} />
            </View>
          </Group>
        ) : null}
      </View>
      {invited.length > 0 ? (
        <Group header={`Invited · ${invited.length}`}>
          {invited.map(({ person, isDeclined }) => (
            <PersonRow key={person.id} id={person.id} name={person.displayName} detail={isDeclined ? "Declined" : "Hasn’t answered yet"}>
              <RowButton title={isDeclined ? "Clear" : "Withdraw"} prominent={false} disabled={busy} label={`${isDeclined ? "Clear" : "Withdraw"} the invitation to ${person.displayName}`} onPress={() => void change(() => withdrawInvitation(client, person.id))} />
              {isDeclined ? <RowButton title="Invite again" disabled={busy} label={`Invite ${person.displayName} again`} onPress={() => void change(() => inviteRower(client, person.id))} /> : null}
            </PersonRow>
          ))}
        </Group>
      ) : null}
      {renewing ? <NewCode onClose={() => setRenewing(false)} /> : null}
    </>
  );
}

function NewCode({ onClose }: { onClose: () => void }) {
  const { busy, error, run } = useAction();
  return (
    <Sheet title="Make a new invite code?" onClose={onClose}>
      <Txt colour="inkSecondary">The old code will stop working.</Txt>
      {error ? <Txt colour="error">{error}</Txt> : null}
      <PrimaryButton title="New code" busy={busy} onPress={() => void run(async () => {
        await clubInviteCode(getSupabase(), true);
        clubChanged();
        onClose();
      })} />
      <TextButton title="Cancel" disabled={busy} onPress={onClose} />
    </Sheet>
  );
}

function Members({ data, change }: { data: Managed; change: Change }) {
  const [open, setOpen] = useState<ClubPerson | null>(null);
  const { role, me, members } = data;
  const canOpen = (person: ClubPerson) => canMakeCoach(role) || canRemove(role, person.role) || assignableRoles(role, person.role).length > 0;
  return (
    <>
      <Group header={`Members · ${members.length}`}>
        {members.map((person) => (
          <PersonRow key={person.id} id={person.id} name={person.displayName} detail={[clubRoleLabel(person.role), person.isCoach ? "Coach" : null, person.id === me ? "You" : null].filter(Boolean).join(" · ")}>
            {canOpen(person) ? <TextButton title="Manage" label={`Manage ${person.displayName}`} onPress={() => setOpen(person)} /> : null}
          </PersonRow>
        ))}
      </Group>
      {open ? <MemberSheet person={open} myRole={role} isMe={open.id === me} change={change} onClose={() => setOpen(null)} /> : null}
    </>
  );
}

function Ownership({ club, data }: { club: ClubDetails; data: Managed }) {
  const [asking, setAsking] = useState<"owner" | "delete" | "leave" | null>(null);
  const [next, setNext] = useState<ClubPerson | null>(null);
  const others = data.members.filter((person) => person.id !== data.me);
  const client = getSupabase();
  const close = () => setAsking(null);
  const finish = async (action: () => Promise<void>) => {
    await action();
    clubChanged();
    close();
    goBack();
  };
  return (
    <>
      {data.role === "owner" ? (
        <Group header="Ownership" footer={others.length === 0 ? "You’re the only member. Delete the club to leave it." : "To leave, hand the club over to another member or delete it."}>
          <GroupButton title="Hand over ownership" disabled={others.length === 0} onPress={() => setAsking("owner")} />
          <GroupButton title="Delete club" destructive onPress={() => setAsking("delete")} />
        </Group>
      ) : (
        <Group header="Membership"><GroupButton title="Leave club" destructive onPress={() => setAsking("leave")} /></Group>
      )}
      {asking === "owner" ? <OptionSheet title="Hand over ownership to…" options={others.map((person) => ({ value: person, name: person.displayName }))} onChange={setNext} onClose={close} /> : null}
      {next ? <Confirm title={`Make ${next.displayName} the owner?`} body="They’ll run the club. You’ll stay on as a co-owner and can leave afterwards." action="Hand over" onClose={() => setNext(null)}
        onConfirm={async () => {
          await transferClubOwnership(client, next.id);
          setNext(null);
          clubChanged();
        }} /> : null}
      {asking === "delete" ? <Confirm title={`Delete ${club.name}?`} body="Everyone in it will be left without a club. Their sessions, metres and PBs stay theirs. This can’t be undone." action="Delete club" onClose={close} onConfirm={() => finish(() => deleteClub(client))} /> : null}
      {asking === "leave" ? <Confirm title={`Leave ${club.name}?`} body="Your sessions, metres and PBs stay yours. You can join a club again any time." action="Leave" onClose={close} onConfirm={() => finish(() => leaveClub(client))} /> : null}
    </>
  );
}
