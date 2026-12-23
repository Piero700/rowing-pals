import { useCallback, useState } from "react";
import { ActivityIndicator } from "react-native";
import { useAction } from "@/auth/useAction";
import { Group, GroupChoice, GroupNote } from "@/design/Grouped";
import { Page } from "@/design/Page";
import { useColours } from "@/design/theme";
import { Txt } from "@/design/Txt";
import { tellPosts } from "@/lib/postEvents";
import { useLoad } from "@/lib/useLoad";
import { loadMine, setPrivate } from "./settingsService";

/** Public or private. The choice saves as soon as it's tapped. */
export function Visibility() {
  const colours = useColours();
  const { data, error } = useLoad(useCallback(loadMine, []));
  const [chosen, setChosen] = useState<boolean | null>(null);
  const { busy, error: failed, run } = useAction();
  if (!data) return <Page title="Profile visibility">{error ? <Txt colour="error">{error}</Txt> : <ActivityIndicator color={colours.ink} />}</Page>;
  const isPrivate = chosen ?? data.isPrivate;
  const choose = (next: boolean) => {
    if (next === isPrivate) return;
    setChosen(next);
    void run(async () => {
      try {
        await setPrivate(data.id, next);
        tellPosts({ kind: "clubChanged" });
      } catch (e) {
        setChosen(!next);
        throw e;
      }
    });
  };
  return (
    <Page title="Profile visibility">
      <Group footer="You can change this at any time. Existing followers keep access if you go private. Your club’s coaches always see your training, age and bodyweight, whichever you choose.">
        <GroupChoice label="Public" detail="Anyone can follow you and see your profile." selected={!isPrivate} disabled={busy} onPress={() => choose(false)} />
        <GroupChoice label="Private" detail="Only followers you approve see your posts." selected={isPrivate} disabled={busy} onPress={() => choose(true)} />
      </Group>
      {failed ? <GroupNote error>{failed}</GroupNote> : null}
    </Page>
  );
}
