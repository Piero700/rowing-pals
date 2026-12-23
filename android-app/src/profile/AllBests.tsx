import { router } from "expo-router";
import { useCallback } from "react";
import { ActivityIndicator } from "react-native";
import { PrimaryButton } from "@/design/Buttons";
import { Hint } from "@/design/Hint";
import { MessageCard } from "@/design/MessageCard";
import { Page } from "@/design/Page";
import { getSupabase, rowsOf } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import { currentViewer } from "@/lib/viewer";
import { BestTiles } from "./ProfileBits";
import { bestTiles, type TestResult } from "./profileRules";

const loadMine = async () => {
  const { userId } = await currentViewer();
  return bestTiles(rowsOf<TestResult[]>(await getSupabase().from("test_results").select("distance_key, distance_m, time_ms").eq("user_id", userId)));
};

export function AllBests() {
  const { data, error, reload } = useLoad(useCallback(loadMine, []));
  return (
    <Page title="Personal bests" onRefresh={reload}>
      <Hint kind="meta">Your recorded bests. Select a test to explore its history.</Hint>
      {data ? <BestTiles tiles={data} onOpen={(key) => router.push({ pathname: "/pbs/[key]", params: { key } })} />
        : error ? <MessageCard title="Couldn’t load your bests" body={error}><PrimaryButton title="Try again" onPress={() => void reload()} /></MessageCard> : <ActivityIndicator accessibilityLabel="Loading" />}
    </Page>
  );
}
