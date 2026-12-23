import { router } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { messageFor } from "@web/auth/authService";
import { DestructiveButton, GlassButton, IconButton, PrimaryButton } from "@/design/Buttons";
import { Group } from "@/design/Grouped";
import { MessageCard } from "@/design/MessageCard";
import { goBack, Page } from "@/design/Page";
import { Press } from "@/design/Press";
import { Sheet } from "@/design/Sheet";
import { useColours } from "@/design/theme";
import { size, space } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { EditedTag, Tag } from "@/feed/EditedTag";
import { pace } from "@/lib/format";
import { usePaceDisplay } from "@/lib/paceDisplay";
import { useLoad } from "@/lib/useLoad";
import type { Test } from "@/log/tests";
import { Avatar } from "@/people/Avatar";
import { ClubName } from "@/people/ClubName";
import type { Filters } from "./filters";
import { FiltersButton } from "./FiltersSheet";
import { deleteClubTest, loadTestBoard, resultText, type BoardRow } from "./testBoards";
import { useBoardFilters } from "./useBoardFilters";

const WEEK_MS = 7 * 86_400_000;

export function TestBoardScreen({ testKey }: { testKey: string }) {
  const { viewer, filters, setFilters } = useBoardFilters();
  const [deleting, setDeleting] = useState(false);
  const { data, error, reload } = useLoad(useCallback(async () => (filters ? loadTestBoard(testKey, filters) : null), [testKey, filters]));
  const test = data?.test ?? null;
  return (
    <Page title={test?.label ?? "Test"} onRefresh={reload} action={data?.clubTestId ? <IconButton name="trash" label="Delete test" colour="error" onPress={() => setDeleting(true)} /> : null}>
      {filters ? <FiltersButton filters={filters} viewer={viewer} onChange={setFilters} /> : null}
      {error ? <MessageCard title="Couldn’t load this leaderboard" body={error}><PrimaryButton title="Try again" onPress={() => void reload()} /></MessageCard>
        : !data ? <ActivityIndicator accessibilityLabel="Loading" />
          : !test ? <MessageCard title="This test has gone" body="Your club no longer has it." />
            : data.rows.length === 0 ? <MessageCard title="Nobody’s set this test yet" body={`Post a ${test.label} main piece to be the first.`} />
              : <Group>{data.rows.map((row, index) => <Line key={row.user_id} row={row} rank={index + 1} test={test} filters={filters} />)}</Group>}
      {deleting && test && data?.clubTestId ? <DeleteTest label={test.label} id={data.clubTestId} onClose={() => setDeleting(false)} /> : null}
    </Page>
  );
}

function Line({ row, rank, test, filters }: { row: BoardRow; rank: number; test: Test; filters: Filters | null }) {
  const colours = useColours();
  const { display } = usePaceDisplay();
  const { display_name: name, clubs } = row.profiles;
  const isNew = !row.isEntered && Date.now() - new Date(row.set_at).getTime() < WEEK_MS;
  const date = new Date(row.set_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  const split = `${pace(row.split_ms, display)}${display === "split" ? " /500m" : ""}`;
  return (
    <Press onPress={() => router.push({ pathname: "/rower/[id]", params: { id: row.user_id } })} accessibilityLabel={[`Rank ${rank}`, name, resultText(test, row), split, row.isEntered && "entered, not photographed", isNew && "new best", date].filter(Boolean).join(", ")}
      style={{ flexDirection: "row", alignItems: "center", gap: space.loose, minHeight: size.rankRow, paddingHorizontal: space.card, paddingVertical: space.tight, backgroundColor: rank <= 3 ? colours.recordsSoft : undefined }}>
      <Txt kind="heading" colour={rank <= 3 ? "records" : "inkSecondary"} style={{ width: size.rankColumn, textAlign: "center" }}>{rank}</Txt>
      <Avatar id={row.user_id} name={name} diameter={size.avatar} streakDays={row.streak} />
      <View style={{ flex: 1, gap: space.hair }}>
        <Txt kind="row" numberOfLines={1}>{name}</Txt>
        <View style={{ flexDirection: "row" }}>
          <View style={{ flexShrink: 1 }}><ClubName club={clubs ?? { name: "No club" }} kind="label" /></View>
          <Txt kind="label" colour="inkSecondary" numberOfLines={1} style={{ flexShrink: 0 }}>{` · ${date}`}</Txt>
        </View>
        <View style={{ flexDirection: "row", gap: space.caption }}>
          {filters?.level === null ? <Tag text={row.category_at_time} /> : null}
          {row.isEntered ? <Tag text="Entered" label="Entered, not photographed" /> : row.segments?.was_edited ? <EditedTag /> : null}
          {isNew ? <Tag text="PB" on="onBrand" fill="records" /> : null}
        </View>
      </View>
      <View style={{ alignItems: "flex-end" }}>
        <Txt kind="heading">{resultText(test, row)}</Txt>
        <Txt kind="label" colour="inkSecondary">{split}</Txt>
      </View>
    </Press>
  );
}

function DeleteTest({ label, id, onClose }: { label: string; id: string; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const remove = async () => {
    setBusy(true);
    try {
      await deleteClubTest(id);
      onClose();
      goBack();
    } catch (e) {
      setError(messageFor(e));
      setBusy(false);
    }
  };
  return (
    <Sheet title={`Delete the ${label} test?`} onClose={onClose}>
      <Txt kind="meta" colour="inkSecondary">Its leaderboard and every result posted to it are deleted for the whole club. The sessions stay on the feed.</Txt>
      {error ? <Txt kind="meta" colour="error">{error}</Txt> : null}
      <DestructiveButton title="Delete test" busy={busy} onPress={() => void remove()} />
      <GlassButton title="Cancel" onPress={onClose} />
    </Sheet>
  );
}
