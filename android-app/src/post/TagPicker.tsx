import { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { messageFor } from "@web/auth/authService";
import { PrimaryButton } from "@/design/Buttons";
import { Group, GroupField } from "@/design/Grouped";
import { Icon } from "@/design/Icon";
import { Press } from "@/design/Press";
import { Sheet } from "@/design/Sheet";
import { useColours } from "@/design/theme";
import { size, space } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { getSupabase, rowsOf } from "@/lib/supabase";
import { currentViewer } from "@/lib/viewer";
import { Avatar } from "@/people/Avatar";

type Mate = { id: string; display_name: string };
export async function clubmatesWhoRow(): Promise<Mate[]> {
  const { clubId, userId } = await currentViewer();
  if (!clubId) return [];
  const rows = rowsOf<Mate[]>(await getSupabase().from("profiles").select("id, display_name").eq("club_id", clubId).not("is_rower", "is", false).neq("id", userId));
  return rows.sort((a, b) => a.display_name.localeCompare(b.display_name));
}

export function TagPicker({ selected, busy, error, onSave, onClose }: { selected: readonly string[]; busy: boolean; error: string | null; onSave: (ids: string[]) => void; onClose: () => void }) {
  const colours = useColours();
  const [people, setPeople] = useState<Mate[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [chosen, setChosen] = useState<string[]>([...selected]);
  const [query, setQuery] = useState("");
  useEffect(() => {
    clubmatesWhoRow().then(setPeople, (e: unknown) => setFailed(messageFor(e)));
  }, []);
  const found = people?.filter((mate) => mate.display_name.toLowerCase().includes(query.trim().toLowerCase())) ?? [];
  const toggle = (id: string) => setChosen(chosen.includes(id) ? chosen.filter((other) => other !== id) : [...chosen, id]);
  return (
    <Sheet title="Trained with" onClose={onClose}>
      <Group footer={chosen.length === 0 ? "Tag the clubmates you trained with. The post says “with …”." : `${chosen.length} tagged`}>
        <GroupField placeholder="Search your club" value={query} onChangeText={setQuery} autoCorrect={false} />
      </Group>
      {!people && !failed ? <ActivityIndicator color={colours.ink} /> : null}
      {people?.length === 0 ? <Txt colour="inkSecondary">Nobody to tag yet: your clubmates who row appear here.</Txt> : null}
      {people?.length && found.length === 0 ? <Txt colour="inkSecondary">Nobody in your club by that name.</Txt> : null}
      {found.length > 0 ? (
        <Group>
          {found.map((mate) => {
            const on = chosen.includes(mate.id);
            return (
              <Press key={mate.id} accessibilityRole="checkbox" accessibilityLabel={mate.display_name} accessibilityState={{ checked: on }} onPress={() => toggle(mate.id)}
                style={{ flexDirection: "row", alignItems: "center", gap: space.loose, minHeight: size.listRow, paddingHorizontal: space.card }}>
                <Avatar id={mate.id} name={mate.display_name} diameter={size.avatarSmall} />
                <View style={{ flex: 1 }}><Txt>{mate.display_name}</Txt></View>
                <Icon name={on ? "checkboxOn" : "checkbox"} colour={on ? "brand" : "inkFaint"} />
              </Press>
            );
          })}
        </Group>
      ) : null}
      {error ?? failed ? <Txt colour="error">{error ?? failed}</Txt> : null}
      <PrimaryButton title="Done" busy={busy} disabled={!people} onPress={() => onSave(chosen)} />
    </Sheet>
  );
}
