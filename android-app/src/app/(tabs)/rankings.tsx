import { useCallback, useRef, useState } from "react";
import { ChallengesView } from "@/challenges/ChallengesView";
import { loadChallenges } from "@/challenges/challengeService";
import { Segmented } from "@/design/Segmented";
import { size } from "@/design/tokens";
import { usePostEvents } from "@/lib/postEvents";
import { useLoad } from "@/lib/useLoad";
import { loadTests } from "@/rankings/testBoards";
import { TestsView } from "@/rankings/TestsView";
import { useBoardFilters } from "@/rankings/useBoardFilters";
import { loadVolume, type Period } from "@/rankings/volume";
import { PinnedRow, VolumeView } from "@/rankings/VolumeView";
import { TabScroll } from "@/shell/TabScroll";

const MODES = ["Volume", "Test results", "Challenges"] as const;

export default function RankingsScreen() {
  const [mode, setMode] = useState(0);
  const [period, setPeriod] = useState<Period>("week");
  const [isPinned, setIsPinned] = useState(false);
  const rowsTop = useRef(0);
  const { viewer, filters, setFilters } = useBoardFilters();
  const volume = useLoad(useCallback(async () => (filters ? loadVolume(filters, period) : null), [filters, period]));
  const tests = useLoad(loadTests);
  const challenges = useLoad(useCallback(() => loadChallenges(), []));
  const reloads = [volume.reload, tests.reload, challenges.reload];
  usePostEvents((event) => {
    if (event.kind !== "comments" && event.kind !== "tagged") reloads.forEach((reload) => void reload());
  });
  const ownRow = volume.data?.rows.findIndex((row) => row.id === volume.data?.viewer.userId) ?? -1;
  const scrolled = (y: number) => setIsPinned(ownRow >= 0 && rowsTop.current > 0 && y > rowsTop.current + (ownRow + 1) * size.rankRow);
  return (
    <TabScroll tab="rankings" title="Rankings" onRefresh={reloads[mode]} onScrolled={scrolled} overlay={mode === 0 && isPinned && volume.data ? <PinnedRow board={volume.data} period={period} /> : null}>
      <Segmented label="Rankings" options={MODES} selected={mode} onSelect={setMode} />
      {mode === 0 ? <VolumeView board={volume.data} error={volume.error} viewer={volume.data?.viewer ?? viewer} period={period} onPeriod={setPeriod} filters={filters} onFilters={setFilters} onRetry={() => void volume.reload()} onRowsTop={(y) => { rowsTop.current = y; }} /> : null}
      {mode === 1 ? <TestsView tests={tests.data} error={tests.error} onReload={tests.reload} /> : null}
      {mode === 2 ? <ChallengesView list={challenges.data} error={challenges.error} onRetry={() => void challenges.reload()} /> : null}
    </TabScroll>
  );
}
