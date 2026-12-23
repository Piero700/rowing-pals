import { useCallback, useState } from "react";
import { ActivityIndicator } from "react-native";
import { useAction } from "@/auth/useAction";
import { blocksSaving, parsed, rowsFrom, type SavedBest } from "@/bests/bestRow";
import { BestsEditor } from "@/bests/BestsEditor";
import { myBests, saveBests } from "@/bests/bestService";
import { TextButton } from "@/design/Buttons";
import { goBack, Page } from "@/design/Page";
import { useColours } from "@/design/theme";
import { Txt } from "@/design/Txt";
import { tellPosts } from "@/lib/postEvents";
import { getSupabase } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import { currentViewer } from "@/lib/viewer";

async function load() {
  const { userId } = await currentViewer();
  return { userId, bests: await myBests(getSupabase(), userId) };
}

export function YourBests() {
  const colours = useColours();
  const { data, error } = useLoad(useCallback(load, []));
  if (data) return <Editor userId={data.userId} saved={data.bests} />;
  return <Page title="Your bests">{error ? <Txt colour="error">{`Couldn’t load your bests: ${error}`}</Txt> : <ActivityIndicator color={colours.ink} />}</Page>;
}

function Editor({ userId, saved }: { userId: string; saved: SavedBest[] }) {
  const [rows, setRows] = useState(() => rowsFrom(saved));
  const { busy, error, run } = useAction();
  const save = () => run(async () => {
    await saveBests(getSupabase(), userId, rows.flatMap((row) => parsed(row) ?? []), saved);
    tellPosts({ kind: "corrected", id: "" });
    goBack();
  });
  return (
    <Page title="Your bests" action={<TextButton title="Save" busy={busy} disabled={rows.some(blocksSaving)} onPress={() => void save()} />}>
      <Txt kind="meta" colour="inkSecondary">Your current bests give your 2k and 5k predictions a starting point before you’ve logged an all-out piece. Each counts for 30 days from when you enter it, fading as your own pieces come in. A best that is a standard test, like a 2k or a 30 minutes, also goes on that test’s leaderboard, marked Entered. Changing it here changes that entry; it never counts as a PB, which needs a monitor photo.</Txt>
      <BestsEditor rows={rows} onChange={setRows} />
      {error ? <Txt kind="meta" colour="error" accessibilityLiveRegion="polite">{error}</Txt> : null}
    </Page>
  );
}
