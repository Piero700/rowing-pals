import { useCallback, useState } from "react";
import { inviteRower, loadInvitations } from "@web/coach/club/clubService";
import { messageFor } from "@web/auth/authService";
import { RowButton } from "@/design/Buttons";
import { Group } from "@/design/Grouped";
import { Hint } from "@/design/Hint";
import { Page } from "@/design/Page";
import { Txt } from "@/design/Txt";
import { getSupabase } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import { searchPeople } from "@/people/peopleService";
import { PersonRow } from "@/people/PersonRow";
import { SearchField, useSettled } from "@/people/SearchField";
import { clubChanged, loadMembership } from "./membership";

async function loadClub() {
  const { club, members } = await loadMembership();
  if (!club) throw new Error("You’re not in a club.");
  const invited = await loadInvitations(getSupabase(), club.id);
  return { name: club.name, members: new Set(members.map((person) => person.id)), invited: new Set(invited.filter((one) => !one.isDeclined).map((one) => one.person.id)) };
}

export function InviteRower() {
  const [text, setText] = useState("");
  const query = useSettled(text);
  const club = useLoad(loadClub);
  const { data: people, error } = useLoad(useCallback(() => searchPeople(query), [query]));
  const [invited, setInvited] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const invite = async (id: string) => {
    setBusy(id);
    setFailed(null);
    try {
      await inviteRower(getSupabase(), id);
      setInvited((held) => new Set(held).add(id));
      clubChanged();
    } catch (e) {
      setFailed(messageFor(e));
    } finally {
      setBusy(null);
    }
  };
  const found = club.data && people?.filter((person) => !club.data?.members.has(person.id));
  const problem = failed ?? club.error ?? error;
  return (
    <Page title="Invite a rower">
      {club.data ? <Hint kind="meta">{`They’ll see the invitation under Your crew and can join ${club.data.name} straight away.`}</Hint> : null}
      <SearchField placeholder="Search rowers" value={text} onChange={setText} />
      {problem ? <Txt kind="meta" colour="error" accessibilityLiveRegion="polite">{problem}</Txt> : null}
      {found?.length === 0 ? <Txt colour="inkSecondary" style={{ textAlign: "center" }}>{query ? "No rowers match that name." : "Search for a rower by name."}</Txt> : null}
      {found && found.length > 0 ? (
        <Group>
          {found.map((person) => {
            const isInvited = invited.has(person.id) || club.data?.invited.has(person.id) === true;
            return (
              <PersonRow key={person.id} id={person.id} name={person.display_name} detail={person.clubs?.name ?? "No club"} isVerified={person.clubs?.is_verified === true}>
                <RowButton title={isInvited ? "Invited" : "Invite"} prominent={!isInvited} disabled={isInvited || busy === person.id} label={isInvited ? `${person.display_name} is invited` : `Invite ${person.display_name}`} onPress={() => void invite(person.id)} />
              </PersonRow>
            );
          })}
        </Group>
      ) : null}
    </Page>
  );
}
