import { useCallback, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import Svg, { Circle, Line as Rule, Path } from "react-native-svg";
import { IconButton, PrimaryButton } from "@/design/Buttons";
import { Hint } from "@/design/Hint";
import { MessageCard } from "@/design/MessageCard";
import { Page } from "@/design/Page";
import { Press } from "@/design/Press";
import { Segmented } from "@/design/Segmented";
import { useColours } from "@/design/theme";
import { profile, radius, size, space } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { duration, metres } from "@/lib/format";
import { getSupabase, rowsOf } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import { currentViewer } from "@/lib/viewer";
import { STANDARD_TESTS, type Test } from "@/log/tests";
import { PredictionCard, TARGETS, usePredictions } from "./Predictions";
import { Panel, SectionTitle } from "./ProfileBits";
import { gain, personalBests, shortTitle, valueText, type PbPoint, type TestResult } from "./profileRules";

const dayText = (date: Date) => date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
const PERIODS = [["3 months", 3], ["6 months", 6], ["All time", null]] as const;

async function loadHistory(test: Test, rower: string | null): Promise<{ name: string | null; points: PbPoint[] }> {
  const client = getSupabase();
  const id = rower ?? (await currentViewer()).userId;
  const [name, results] = await Promise.all([
    client.from("profiles").select("display_name").eq("id", id).maybeSingle().then((answer) => (answer.data?.display_name as string | undefined) ?? null),
    client.from("test_results").select("id, distance_key, distance_m, time_ms, set_at").eq("user_id", id).eq("distance_key", test.key).order("set_at").then((answer) => rowsOf<(TestResult & { id: string; set_at: string })[]>(answer)),
  ]);
  return { name, points: personalBests(test, results) };
}

/** How a personal best got there: each result that beat the one before. */
export function PbHistory({ testKey, rower }: { testKey: string; rower: string | null }) {
  const test = STANDARD_TESTS.find((one) => one.key === testKey);
  return test ? <History test={test} rower={rower} /> : <Page title="PB history"><MessageCard title="This test isn’t here" body="Go back and choose another." /></Page>;
}

function History({ test, rower }: { test: Test; rower: string | null }) {
  const { data, error, reload } = useLoad(useCallback(() => loadHistory(test, rower), [test, rower]));
  const [period, setPeriod] = useState(2);
  const [chosen, setChosen] = useState<string | null>(null);
  const months = PERIODS[period][1];
  const now = new Date();
  const since = months === null ? null : new Date(now.getFullYear(), now.getMonth() - months, now.getDate());
  const points = (data?.points ?? []).filter((point) => !since || point.at >= since);
  const latest = data?.points[data.points.length - 1];
  const better = data ? gain(data.points) : null;
  return (
    <Page title={`PB history · ${shortTitle(test)}`} onRefresh={reload}>
      {data?.name ? <Txt kind="meta" colour="inkSecondary">{data.name}</Txt> : null}
      {rower ? null : <Predicted test={test} />}
      {error ? <MessageCard title="Couldn’t load this history" body={error}><PrimaryButton title="Try again" onPress={() => void reload()} /></MessageCard> : null}
      {!data && !error ? <ActivityIndicator accessibilityLabel="Loading" /> : null}
      {data && !latest ? <Panel><Txt kind="meta" colour="inkSecondary">{`No ${test.label} results yet.`}</Txt></Panel> : null}
      {latest ? (
        <>
          <Panel style={{ flexDirection: "row", alignItems: "center" }}>
            <View accessible style={{ flex: 1 }}>
              <Txt kind="metaStrong" colour="inkSecondary">Current personal best</Txt>
              <Txt kind="bigResult" colour="records">{valueText(test, latest.value)}</Txt>
              <Txt kind="meta" colour="inkSecondary">{dayText(latest.at)}</Txt>
            </View>
            {better ? <Better text={test.durationMs === null ? `${duration(better)} faster` : `${metres(better)} further`} /> : null}
          </Panel>
          <Segmented label="Period" options={PERIODS.map(([name]) => name)} selected={period} onSelect={setPeriod} />
          {points.length === 0 ? <Panel><Txt kind="meta" colour="inkSecondary">No personal bests in this period.</Txt></Panel> : (
            <>
              <Progress test={test} points={points} latest={latest.id} shown={Math.max(0, points.some((p) => p.id === chosen) ? points.findIndex((p) => p.id === chosen) : points.length - 1)} onShow={(index) => setChosen(points[index].id)} />
              <Results test={test} points={points} latest={latest.id} onShow={setChosen} />
            </>
          )}
        </>
      ) : null}
    </Page>
  );
}

function Predicted({ test }: { test: Test }) {
  const target = TARGETS.find((one) => one.title === test.key);
  return target ? <PredictedCard target={target} /> : null;
}
function PredictedCard({ target }: { target: (typeof TARGETS)[number] }) {
  return <PredictionCard target={target} predictions={usePredictions(target)} />;
}

function Better({ text }: { text: string }) {
  const colours = useColours();
  return <View style={{ paddingHorizontal: space.loose, paddingVertical: space.chip, borderRadius: radius.full, backgroundColor: colours.recordsSoft }}><Txt kind="metaStrong" colour="records">{text}</Txt></View>;
}

type ProgressProps = { test: Test; points: readonly PbPoint[]; latest: string; shown: number; onShow: (index: number) => void };
function Progress({ test, points, latest, shown, onShow }: ProgressProps) {
  const colours = useColours();
  const [width, setWidth] = useState(0);
  const timed = test.durationMs !== null;
  const values = points.map((point) => point.value);
  const low = Math.min(...values);
  const high = Math.max(...values);
  // Room above and below, so one result doesn't sit on the edge.
  const bottom = Math.max(0, low - (timed ? Math.max((high - low) * 0.25, 200) : Math.max((high - low) * 0.25, 5000)));
  const top = high + (timed ? Math.max((high - low) * 0.25, 200) : Math.max((high - low) * 0.25, 5000));
  const first = points[0].at.getTime();
  const span = points[points.length - 1].at.getTime() - first;
  const inset = profile.pbDotShown + space.hair;
  const height = profile.pbChart;
  const x = (point: PbPoint) => (span === 0 ? width / 2 : inset + ((point.at.getTime() - first) / span) * (width - 2 * inset));
  const y = (value: number) => height - ((value - bottom) / (top - bottom)) * height;
  const line = points.map((point, index) => `${index ? "L" : "M"}${x(point)} ${y(point.value)}`).join(" ");
  const point = points[shown];
  const nearest = (at: number) => points.reduce((best, one, index) => (Math.abs(x(one) - at) < Math.abs(x(points[best]) - at) ? index : best), 0);
  const month = (date: Date) => date.toLocaleDateString("en-GB", { month: "short", year: "2-digit" });
  const grid = [0, 1, 2, 3].map((step) => bottom + ((top - bottom) * (step + 0.5)) / 4);
  return (
    <Panel>
      <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" }}>
        <Txt kind="heading">PB progression</Txt>
        <Txt kind="label" colour="inkSecondary">{timed ? "Higher is further" : "Lower is faster"}</Txt>
      </View>
      <Txt kind="meta" colour="inkSecondary">{timed ? "Distance · metres" : "Time · min:sec"}</Txt>
      <View style={{ flexDirection: "row", gap: space.tight }}>
        <View importantForAccessibility="no-hide-descendants" style={{ height }}>
          {/* The widest label gives the column its width; the rest sit on their lines. */}
          <Txt kind="note" style={{ opacity: 0 }}>{valueText(test, top)}</Txt>
          {grid.map((value) => <Txt key={value} kind="note" colour="inkSecondary" numberOfLines={1} style={{ position: "absolute", right: 0, top: y(value) - space.tight }}>{valueText(test, value)}</Txt>)}
        </View>
        <View accessible accessibilityLabel={`PB progression chart. ${dayText(point.at)}, ${valueText(test, point.value)}`} style={{ flex: 1, height }} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
          onStartShouldSetResponder={() => true} onResponderRelease={(event) => onShow(nearest(event.nativeEvent.locationX))}>
          {width > 0 ? (
            <View pointerEvents="none">
              <Svg width={width} height={height}>
                {grid.map((value) => <Rule key={value} x1={0} x2={width} y1={y(value)} y2={y(value)} stroke={colours.line} strokeWidth={size.hairline} strokeDasharray="3 5" />)}
                {points.length > 1 ? <Path d={`${line} L${x(points[points.length - 1])} ${height} L${x(points[0])} ${height} Z`} fill={colours.brandSoft} /> : null}
                {points.length > 1 ? <Path d={line} fill="none" stroke={colours.brand} strokeWidth={profile.pbLine} strokeLinecap="round" strokeLinejoin="round" /> : null}
                <Rule x1={x(point)} x2={x(point)} y1={0} y2={height} stroke={colours.records} strokeWidth={1} strokeDasharray="3 4" />
                {points.map((one, index) => <Circle key={one.id} cx={x(one)} cy={y(one.value)} r={index === shown ? profile.pbDotShown : profile.pbDot} fill={index === shown ? colours.records : colours.card} stroke={colours.brand} strokeWidth={2} />)}
              </Svg>
            </View>
          ) : null}
        </View>
      </View>
      {span > 0 ? <View style={{ flexDirection: "row", justifyContent: "space-between" }}>{[points[0], points[points.length - 1]].map((one) => <Txt key={one.id} kind="note" colour="inkSecondary">{month(one.at)}</Txt>)}</View> : null}
      <View accessible style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: space.loose, borderRadius: radius.panel, backgroundColor: colours.raised }}>
        <View>
          <Txt>{dayText(point.at)}</Txt>
          <Txt kind="label" colour="inkSecondary">{point.id === latest ? "Latest personal best" : "Personal best"}</Txt>
        </View>
        <Txt kind="figure" colour="brand">{valueText(test, point.value)}</Txt>
      </View>
      {points.length > 1 ? (
        <>
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.gap }}>
            <IconButton name="chevronLeft" label="Previous result" disabled={shown === 0} onPress={() => onShow(shown - 1)} />
            <Slider count={points.length} at={shown} onChange={onShow} value={`${dayText(point.at)}, ${valueText(test, point.value)}`} />
            <IconButton name="chevronRight" label="Next result" disabled={shown === points.length - 1} onPress={() => onShow(shown + 1)} />
          </View>
          <Hint>Tap the line or slide to explore each result.</Hint>
        </>
      ) : null}
    </Panel>
  );
}

function Slider({ count, at, onChange, value }: { count: number; at: number; onChange: (index: number) => void; value: string }) {
  const colours = useColours();
  const [width, setWidth] = useState(0);
  const travel = Math.max(1, width - profile.thumb);
  const move = (x: number) => {
    const index = Math.round(Math.min(Math.max((x - profile.thumb / 2) / travel, 0), 1) * (count - 1));
    if (index !== at) onChange(index);
  };
  return (
    <View accessible accessibilityRole="adjustable" accessibilityLabel="Result" accessibilityValue={{ text: value }} accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(event) => onChange(Math.min(Math.max(at + (event.nativeEvent.actionName === "increment" ? 1 : -1), 0), count - 1))}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)} onStartShouldSetResponder={() => true} onResponderTerminationRequest={() => false}
      onResponderGrant={(event) => move(event.nativeEvent.locationX)} onResponderMove={(event) => move(event.nativeEvent.locationX)}
      style={{ flex: 1, height: profile.track, borderRadius: radius.full, borderWidth: size.hairline, borderColor: colours.glassEdge, backgroundColor: colours.glassFill }}>
      <View pointerEvents="none" style={{ width: profile.thumb, height: "100%", borderRadius: radius.full, borderWidth: size.hairline, borderColor: colours.glassEdge, backgroundColor: colours.glassFillStrong, transform: [{ translateX: width ? (at / (count - 1)) * travel : 0 }] }} />
    </View>
  );
}

function Results({ test, points, latest, onShow }: { test: Test; points: readonly PbPoint[]; latest: string; onShow: (id: string) => void }) {
  const colours = useColours();
  return (
    <View>
      <SectionTitle title="Personal best history" />
      <View style={{ overflow: "hidden", borderRadius: radius.card, borderWidth: size.hairline, borderColor: colours.cardEdge, backgroundColor: colours.card }}>
        {[...points].reverse().map((point, index) => {
          const isNow = point.id === latest;
          return (
            <Press key={point.id} onPress={() => onShow(point.id)} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: size.listRow, paddingHorizontal: space.card, paddingVertical: space.tight, borderTopWidth: index ? size.hairline : 0, borderTopColor: colours.line, backgroundColor: isNow ? colours.brandSoft : undefined }}>
              <View>
                <Txt colour={isNow ? "brand" : "ink"}>{dayText(point.at)}</Txt>
                <Txt kind="label" colour="inkSecondary">{isNow ? "Current PB" : "Personal best"}</Txt>
              </View>
              <Txt kind="heading" colour={isNow ? "brand" : "ink"}>{valueText(test, point.value)}</Txt>
            </Press>
          );
        })}
      </View>
    </View>
  );
}
