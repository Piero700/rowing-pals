import { router, useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { createSquad, deleteSquad, loadSquads, renameSquad, setSquadMembers, type ClubPerson, type ClubSquad } from "@web/coach/club/clubService";
import { useAction } from "@/auth/useAction";
import { GlassButton, TextButton } from "@/design/Buttons";
import { Group, GroupButton, GroupField } from "@/design/Grouped";
import { Hint } from "@/design/Hint";
import { Icon } from "@/design/Icon";
import { goBack, Page } from "@/design/Page";
import { Press } from "@/design/Press";
import { useColours } from "@/design/theme";
import { icon, size, space } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { capitalised } from "@/lib/format";
import { getSupabase } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import { Avatar } from "@/people/Avatar";
import { Confirm } from "@/shell/Confirm";
import { clubChanged, loadMembership, squadLine } from "./membership";

async function load(): Promise<{ squads: ClubSquad[]; rowers: ClubPerson[] }> {
  const { club, members } = await loadMembership();
  if (!club) throw new Error("You’re not in a club.");
  const squads = await loadSquads(getSupabase(), club.id);
  return { squads, rowers: members.filter((person) => person.isRower).sort((a, b) => a.displayName.localeCompare(b.displayName)) };
}

export function Squads() {
  const colours = useColours();
  const { data, error, reload } = useLoad(load);
  useFocusEffect(useCallback(() => void reload(), [reload]));
  const line = (squad: ClubSquad) => squadLine((data?.rowers ?? []).filter((person) => squad.memberIds.includes(person.id)).map((person) => person.displayName));
  return (
    <Page title="Squads" onRefresh={reload}>
      {error ? <Txt kind="meta" colour="error">{error}</Txt> : null}
      {!data && !error ? <ActivityIndicator color={colours.ink} /> : null}
      {data?.squads.length === 0 ? <Txt colour="inkSecondary">No squads yet.</Txt> : null}
      {data && data.squads.length > 0 ? (
        <Group>
          {data.squads.map((squad) => (
            <Press key={squad.id} accessibilityLabel={`${squad.name}, ${line(squad)}`} onPress={() => router.push({ pathname: "/club/squad", params: { id: squad.id } })}
              style={{ flexDirection: "row", alignItems: "center", gap: space.loose, minHeight: size.listRow, paddingHorizontal: space.card, paddingVertical: space.tight }}>
              <View style={{ flex: 1 }}>
                <Txt kind="row">{squad.name}</Txt>
                <Txt kind="meta" colour="inkSecondary" numberOfLines={2}>{line(squad)}</Txt>
              </View>
              <Icon name="chevronRight" size={icon.small} colour="inkFaint" />
            </Press>
          ))}
        </Group>
      ) : null}
      <Hint>Rowers can be in more than one squad. Squads are filters and workout targets: coaches still see every rower in the club.</Hint>
      <GlassButton title="New squad" onPress={() => router.push("/club/squad")} />
    </Page>
  );
}

export function SquadEdit({ id }: { id: string | null }) {
  const colours = useColours();
  const { data, error } = useLoad(load);
  const squad = data?.squads.find((one) => one.id === id) ?? null;
  if (!data || (id && !squad)) {
    return <Page title={id ? "Edit squad" : "New squad"}>{data || error ? <Txt colour={error ? "error" : "inkSecondary"}>{error ?? "This squad has been deleted."}</Txt> : <ActivityIndicator color={colours.ink} />}</Page>;
  }
  return <SquadForm squad={squad} rowers={data.rowers} />;
}

function SquadForm({ squad, rowers }: { squad: ClubSquad | null; rowers: ClubPerson[] }) {
  const [name, setName] = useState(squad?.name ?? "");
  const [members, setMembers] = useState<ReadonlySet<string>>(() => new Set(squad?.memberIds.filter((id) => rowers.some((person) => person.id === id))));
  const [deleting, setDeleting] = useState(false);
  /** Made already, if saving its members failed: trying again must not make a second one. */
  const made = useRef<string | null>(null);
  const { busy, error, run } = useAction();
  const client = getSupabase();
  const everyone = rowers.length > 0 && rowers.every((person) => members.has(person.id));
  const save = () => run(async () => {
    const trimmed = name.trim();
    const isSame = squad !== null && squad.memberIds.length === members.size && squad.memberIds.every((id) => members.has(id));
    if (squad && squad.name !== trimmed) await renameSquad(client, squad.id, trimmed);
    made.current ??= squad?.id ?? (await createSquad(client, trimmed));
    if (!isSame) await setSquadMembers(client, made.current, [...members]);
    clubChanged();
    goBack();
  });
  const toggle = (id: string) => setMembers((held) => {
    const next = new Set(held);
    if (!next.delete(id)) next.add(id);
    return next;
  });
  return (
    <Page title={squad ? "Edit squad" : "New squad"} action={<TextButton title="Save" busy={busy} disabled={!name.trim()} onPress={() => void save()} />}>
      <Group><GroupField label="Name" placeholder="Squad name" value={name} onChangeText={setName} autoCapitalize="words" /></Group>
      {error ? <Txt kind="meta" colour="error" accessibilityLiveRegion="polite">{error}</Txt> : null}
      <View>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: space.card }}>
          <Txt kind="section" colour="inkSecondary" accessibilityRole="header">{`Members · ${members.size} selected`}</Txt>
          <TextButton title={everyone ? "Select none" : "Select all"} disabled={rowers.length === 0} onPress={() => setMembers(new Set(everyone ? [] : rowers.map((person) => person.id)))} />
        </View>
        {rowers.length === 0 ? <Txt colour="inkSecondary">Nobody who rows is in the club yet.</Txt> : (
          <Group>
            {rowers.map((person) => (
              <Press key={person.id} accessibilityRole="checkbox" accessibilityState={{ checked: members.has(person.id) }} accessibilityLabel={`${person.displayName}, ${capitalised(person.category)}`} onPress={() => toggle(person.id)}
                style={{ flexDirection: "row", alignItems: "center", gap: space.loose, minHeight: size.listRow, paddingHorizontal: space.card, paddingVertical: space.tight }}>
                <Avatar id={person.id} name={person.displayName} />
                <View style={{ flex: 1 }}>
                  <Txt kind="row">{person.displayName}</Txt>
                  <Txt kind="meta" colour="inkSecondary">{capitalised(person.category)}</Txt>
                </View>
                <CheckRing on={members.has(person.id)} />
              </Press>
            ))}
          </Group>
        )}
      </View>
      {squad ? <Group><GroupButton title="Delete squad" destructive disabled={busy} onPress={() => setDeleting(true)} /></Group> : null}
      {deleting && squad ? (
        <Confirm title={`Delete ${squad.name}?`} body="Its rowers stay in the club and in any other squads." action="Delete" onClose={() => setDeleting(false)}
          onConfirm={async () => {
            await deleteSquad(client, squad.id);
            clubChanged();
            goBack();
          }} />
      ) : null}
    </Page>
  );
}

function CheckRing({ on }: { on: boolean }) {
  const colours = useColours();
  if (on) return <Icon name="checkCircle" size={icon.large} colour="brand" />;
  return <View style={{ width: icon.regular, height: icon.regular, margin: space.hair, borderRadius: icon.regular / 2, borderWidth: size.hairline * 3, borderColor: colours.line }} />;
}
