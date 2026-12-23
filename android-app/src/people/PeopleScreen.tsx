import { useCallback, useState } from "react";
import { ActivityIndicator } from "react-native";
import { messageFor } from "@web/auth/authService";
import { Group } from "@/design/Grouped";
import { Hint } from "@/design/Hint";
import { Page } from "@/design/Page";
import { useColours } from "@/design/theme";
import { Txt } from "@/design/Txt";
import { getSupabase } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import { FollowPill } from "./FollowPill";
import { follow, unfollow, type FollowState } from "./follows";
import { loadPeople, type PeopleList, type Person } from "./peopleService";
import { PersonRow } from "./PersonRow";
import { SearchField, useSettled } from "./SearchField";

const TITLES: Record<PeopleList, string> = { followers: "Followers", following: "Following", find: "Find rowers" };
const EMPTY: Record<PeopleList, string> = { followers: "No followers yet.", following: "Not following anyone yet.", find: "No rowers match that search." };

/** Someone's followers or the people they follow, or everyone, to search. */
export function PeopleScreen({ list, of = null }: { list: PeopleList; of?: string | null }) {
  const colours = useColours();
  const [text, setText] = useState("");
  const query = useSettled(text);
  const { data, error, busy, reload } = useLoad(useCallback(() => loadPeople(list, of, query), [list, of, query]));
  const [changed, setChanged] = useState<ReadonlyMap<string, FollowState>>(new Map());
  const [failed, setFailed] = useState<string | null>(null);
  const toggle = async (person: Person, state: FollowState) => {
    try {
      setFailed(null);
      const next = state === "none" ? await follow(getSupabase(), person.id) : await unfollow(getSupabase(), person.id).then(() => "none" as const);
      setChanged((held) => new Map(held).set(person.id, next));
    } catch (e) {
      setFailed(messageFor(e));
    }
  };
  const refresh = async () => {
    await reload();
    setChanged(new Map());
  };
  const problem = failed ?? error;
  return (
    <Page title={TITLES[list]} onRefresh={refresh}>
      {list === "find" ? <><Hint kind="meta">Search your rowing community</Hint><SearchField placeholder="Search rowers" value={text} onChange={setText} /></> : null}
      {problem ? <Txt kind="meta" colour="error" accessibilityLiveRegion="polite">{problem}</Txt> : null}
      {!data && busy ? <ActivityIndicator color={colours.ink} /> : null}
      {data?.people.length === 0 ? <Txt colour="inkSecondary" style={{ textAlign: "center" }}>{EMPTY[list]}</Txt> : null}
      {data && data.people.length > 0 ? (
        <Group>
          {data.people.map((person) => {
            const state = changed.get(person.id) ?? data.states.get(person.id) ?? "none";
            return (
              <PersonRow key={person.id} id={person.id} name={person.display_name} isPrivate={person.is_private} isVerified={person.clubs?.is_verified === true}
                detail={[person.username ? `@${person.username}` : null, person.clubs?.name ?? "No club"].filter(Boolean).join(" · ")}>
                {person.id === data.me ? null : <FollowPill state={state} followsYou={data.followsMe.has(person.id)} onPress={() => toggle(person, state)} />}
              </PersonRow>
            );
          })}
        </Group>
      ) : null}
    </Page>
  );
}
