import { router } from "expo-router";
import { ActivityIndicator, View } from "react-native";
import { PrimaryButton } from "@/design/Buttons";
import { Group } from "@/design/Grouped";
import { MessageCard } from "@/design/MessageCard";
import { Press } from "@/design/Press";
import { Segmented } from "@/design/Segmented";
import { useColours } from "@/design/theme";
import { radius, size, space } from "@/design/tokens";
import { Glass } from "@/design/Glass";
import { Txt } from "@/design/Txt";
import { distanceIn, distanceParts, plural, type DistanceUnit } from "@/lib/format";
import { distanceUnit } from "@/lib/prefs";
import type { Viewer } from "@/lib/viewer";
import { Avatar } from "@/people/Avatar";
import { ClubName } from "@/people/ClubName";
import { FiltersButton } from "./FiltersSheet";
import type { Filters } from "./filters";
import type { Period, VolumeBoard, VolumeRow } from "./volume";

const PERIODS: readonly Period[] = ["week", "month", "year"];
const ADJECTIVES = { week: "Weekly", month: "Monthly", year: "Yearly" };
const levelName = (level: string | null) => (level === "senior" ? "Senior" : level === "novice" ? "Novice" : null);
const openRower = (id: string) => router.push({ pathname: "/rower/[id]", params: { id } });

type Props = {
  board: VolumeBoard | null; error: string | null; viewer: Viewer | null; period: Period; onPeriod: (period: Period) => void; filters: Filters | null; onFilters: (filters: Filters) => void;
  onRetry: () => void; onRowsTop: (y: number) => void;
};
export function VolumeView({ board, error, viewer, period, onPeriod, filters, onFilters, onRetry, onRowsTop }: Props) {
  const [unit] = distanceUnit.use();
  return (
    <>
      <Segmented label="Period" options={["Week", "Month", "Year"]} selected={PERIODS.indexOf(period)} onSelect={(i) => onPeriod(PERIODS[i])} />
      {board && viewer?.isRower ? <Hero board={board} period={period} unit={unit} /> : null}
      {filters ? (
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.gap }}>
          <FiltersButton filters={filters} viewer={viewer} onChange={onFilters} />
          {board ? <Txt kind="meta" colour="inkSecondary">{plural(board.rows.length, "rower")}</Txt> : null}
        </View>
      ) : null}
      {error ? <MessageCard title="Couldn’t load the leaderboard" body={error}><PrimaryButton title="Try again" onPress={onRetry} /></MessageCard>
        : !board ? <ActivityIndicator accessibilityLabel="Loading" style={{ paddingVertical: space.group }} />
          : board.rows.length === 0 ? <Empty noClub={filters?.scope === "club" && !board.viewer.clubId} />
            : (
              <View onLayout={(e) => onRowsTop(e.nativeEvent.layout.y)}>
                <Group>{board.rows.map((row) => <Line key={row.id} row={row} isYou={row.id === board.viewer.userId} unit={unit} />)}</Group>
              </View>
            )}
    </>
  );
}

function Hero({ board, period, unit }: { board: VolumeBoard; period: Period; unit: DistanceUnit }) {
  const colours = useColours();
  const index = board.rows.findIndex((row) => row.id === board.viewer.userId);
  const own = index < 0 ? null : board.rows[index];
  const total = distanceParts(own?.metres ?? 0, unit);
  const leader = board.rows[0];
  const sentence = !own ? (board.inGroup ? `No metres logged this ${period} yet` : "You are outside these filters")
    : index === 0 ? "You lead this group" : `${distanceIn(board.rows[index - 1].metres - own.metres + 1, unit)} to move into #${board.rows[index - 1].rank}`;
  return (
    <View accessible style={{ gap: space.caption, padding: space.screen, borderRadius: radius.card, borderWidth: size.hairline, borderColor: colours.line, backgroundColor: colours.recordsSoft }}>
      <Txt kind="metaStrong" colour="records">{`${ADJECTIVES[period]} volume · You${own ? ` · #${own.rank}` : ""}`}</Txt>
      <Txt kind="title">{total.value}<Txt kind="heading">{` ${total.unit}`}</Txt></Txt>
      <Txt>{sentence}</Txt>
      {leader ? <Txt kind="label" colour="inkSecondary">{`Group leader · ${leader === own ? "You" : leader.name} · ${distanceIn(leader.metres, unit)}`}</Txt> : null}
    </View>
  );
}

function Empty({ noClub }: { noClub: boolean }) {
  return noClub
    ? <MessageCard title="You’re not in a club" body="Join one to see how your metres stack up against your crew."><PrimaryButton title="Find a club" onPress={() => router.push("/club/find")} /></MessageCard>
    : <MessageCard title="Nobody’s logged metres here yet" body="Post a session to be the first on the board." />;
}

function Line({ row, isYou, unit }: { row: VolumeRow; isYou: boolean; unit: DistanceUnit }) {
  const colours = useColours();
  const first = row.rank === 1;
  const total = distanceParts(row.metres, unit);
  const level = levelName(row.level);
  return (
    <Press accessibilityLabel={`Rank ${row.rank}, ${row.name}${isYou ? ", you" : ""}, ${distanceIn(row.metres, unit)}`} onPress={() => openRower(row.id)}
      style={{ flexDirection: "row", alignItems: "center", gap: space.tight, minHeight: size.rankRow, paddingHorizontal: space.loose, borderLeftWidth: size.rankBar, borderLeftColor: first ? colours.rank : "transparent", backgroundColor: first ? colours.rankSoft : isYou ? colours.brandSoft : undefined }}>
      <Txt kind="heading" colour={first ? "rank" : "inkSecondary"} style={{ width: size.rankColumn, textAlign: "center" }}>{first ? "♛" : row.rank}</Txt>
      <Avatar id={row.id} name={row.name} diameter={size.boardAvatar} streakDays={row.streak} />
      <View style={{ flex: 1, gap: 1 }}>
        <Txt kind="row" numberOfLines={1}>{isYou ? `${row.name} (you)` : row.name}</Txt>
        <View style={{ flexDirection: "row" }}>
          <View style={{ flexShrink: 1 }}><ClubName club={row.club ?? { name: "No club" }} kind="label" /></View>
          {level ? <Txt kind="label" colour="inkSecondary">{` · ${level}`}</Txt> : null}
        </View>
      </View>
      <View style={{ alignItems: "flex-end" }}>
        <Txt kind="row" colour={first ? "rank" : "ink"}>{total.value}</Txt>
        <Txt kind="label" colour="inkSecondary">{unit === "metres" ? "metres" : "km"}</Txt>
      </View>
    </Press>
  );
}

/** Your own row, kept above the tab bar once you have scrolled past it. */
export function PinnedRow({ board, period }: { board: VolumeBoard; period: Period }) {
  const colours = useColours();
  const [unit] = distanceUnit.use();
  const row = board.rows.find((one) => one.id === board.viewer.userId);
  if (!row) return null;
  return (
    <View pointerEvents="none" style={{ position: "absolute", left: space.screen, right: space.screen, bottom: size.tabBar + size.tabBottom + space.section }}>
      <Glass radius={radius.full} selected style={{ backgroundColor: colours.card, borderRadius: radius.full, flexDirection: "row", alignItems: "center", gap: space.gap, paddingVertical: space.tight, paddingHorizontal: space.screen }}>
        <Txt kind="heading">{row.rank}</Txt>
        <Avatar id={row.id} name={row.name} diameter={size.boardAvatar} streakDays={row.streak} />
        <View style={{ flex: 1 }}><Txt kind="row">You</Txt><Txt kind="label" colour="inkSecondary">{`This ${period}`}</Txt></View>
        <Txt kind="heading">{distanceIn(row.metres, unit)}</Txt>
      </Glass>
    </View>
  );
}
