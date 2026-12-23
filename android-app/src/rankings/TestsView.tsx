import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { PrimaryButton } from "@/design/Buttons";
import { Icon } from "@/design/Icon";
import { MessageCard } from "@/design/MessageCard";
import { Press } from "@/design/Press";
import { useColours } from "@/design/theme";
import { icon, radius, size, space } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { duration } from "@/lib/format";
import { Avatar } from "@/people/Avatar";
import { AddClubTest } from "./AddClubTest";
import type { GroupBest, Tests, TestTile } from "./testBoards";

const open = (key: string) => router.push({ pathname: "/test/[key]", params: { key } });
const COLUMNS = 3;

export function TestsView({ tests, error, onReload }: { tests: Tests | null; error: string | null; onReload: () => Promise<void> }) {
  const [adding, setAdding] = useState(false);
  if (error) return <MessageCard title="Couldn’t load your results" body={error}><PrimaryButton title="Try again" onPress={() => void onReload()} /></MessageCard>;
  if (!tests) return <ActivityIndicator accessibilityLabel="Loading" style={{ paddingVertical: space.group }} />;
  const cells = [...tests.tiles.map((tile) => <Tile key={tile.test.key} tile={tile} />), ...(tests.canManage ? [<AddTile key="add" onPress={() => setAdding(true)} />] : [])];
  const rows = Array.from({ length: Math.ceil(cells.length / COLUMNS) }, (_, i) => cells.slice(i * COLUMNS, (i + 1) * COLUMNS));
  return (
    <>
      {tests.group ? (
        <View style={{ gap: space.tight }}>
          <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: space.tight }}>
            <Txt kind="section" colour="inkSecondary" accessibilityRole="header">Best in your group</Txt>
            <Txt kind="label" colour="inkSecondary" numberOfLines={1} style={{ flexShrink: 1 }}>{tests.group.caption}</Txt>
          </View>
          <View style={{ flexDirection: "row", gap: space.gap }}>{tests.group.bests.map((best) => <GroupBestCard key={best.test.key} best={best} />)}</View>
          <Txt kind="section" colour="inkSecondary" accessibilityRole="header" style={{ marginTop: space.gap }}>Your results</Txt>
        </View>
      ) : null}
      {rows.map((row, index) => (
        <View key={index} style={{ flexDirection: "row", gap: space.gap }}>
          {row}
          {Array.from({ length: COLUMNS - row.length }, (_, i) => <View key={i} style={{ flex: 1 }} />)}
        </View>
      ))}
      {adding ? <AddClubTest existing={tests.clubTests} onClose={() => setAdding(false)} onAdded={onReload} /> : null}
    </>
  );
}

function GroupBestCard({ best }: { best: GroupBest }) {
  const colours = useColours();
  const { leader } = best;
  const name = best.isYou ? "You" : leader?.name;
  return (
    <Press outer={{ flex: 1 }} onPress={() => open(best.test.key)} accessibilityLabel={`${best.test.label}${leader ? ` best in your group: ${name}, ${duration(leader.timeMs)}` : ""}. ${best.standing}. Open the board`}
      style={{ minHeight: size.groupBest, gap: space.gap, padding: space.card, borderRadius: radius.input, borderWidth: 1, borderColor: colours.rank, backgroundColor: colours.rankSoft }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Txt kind="metaStrong" colour="rank">{`${best.test.label} · Best`}</Txt>
        <Icon name="chevronRight" size={icon.small} colour="rank" />
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.tight }}>
        {leader ? <Avatar id={leader.id} name={leader.name} diameter={size.avatarSmall} /> : null}
        <Txt kind="row" numberOfLines={1} style={{ flexShrink: 1 }}>{name ?? "No one yet"}</Txt>
      </View>
      <View style={{ flex: 1, justifyContent: "flex-end", gap: space.hair }}>
        <Txt kind="groupBest" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{leader ? duration(leader.timeMs) : "—"}</Txt>
        <Txt kind="label" colour="inkSecondary" numberOfLines={2}>{best.standing}</Txt>
      </View>
    </Press>
  );
}

const useTile = () => {
  const colours = useColours();
  return { minHeight: size.testTile, alignItems: "center", justifyContent: "center", gap: space.chip, padding: space.chip, borderRadius: radius.input, backgroundColor: colours.raised } as const;
};

function Tile({ tile: { test, best, predicted } }: { tile: TestTile }) {
  return (
    <Press outer={{ flex: 1 }} onPress={() => open(test.key)} accessibilityLabel={`${test.label}, ${best ? `your best ${best}` : "no result yet"}${predicted ? `, predicted ${predicted}` : ""}. Open the board`} style={useTile()}>
      <Txt kind="name" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{test.label}</Txt>
      <Txt kind="metaStrong" colour={best ? "records" : "inkFaint"} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{best ?? "—"}</Txt>
      {predicted ? <Txt kind="label" colour="inkSecondary" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{`Predicted ${predicted}`}</Txt> : null}
    </Press>
  );
}

function AddTile({ onPress }: { onPress: () => void }) {
  return (
    <Press outer={{ flex: 1 }} onPress={onPress} accessibilityLabel="Add a club test" style={useTile()}>
      <Icon name="plus" size={icon.large} colour="brand" />
      <Txt kind="metaStrong" colour="brand">Add test</Txt>
    </Press>
  );
}
