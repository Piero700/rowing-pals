import { useCallback, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { isShowable } from "@web/coach/predictions/predictionHistory";
import { TextButton } from "@/design/Buttons";
import { Group } from "@/design/Grouped";
import { Hint } from "@/design/Hint";
import { Icon } from "@/design/Icon";
import { Press } from "@/design/Press";
import { Sheet } from "@/design/Sheet";
import { useColours } from "@/design/theme";
import { radius, size, space } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { myPredictions, type Prediction } from "@/lib/predictions";
import { useLoad } from "@/lib/useLoad";
import { Line, Panel, SectionTitle } from "./ProfileBits";
import { adviceOf, bandText, confidenceLines, emptyText, heldNote, HOW_IT_WORKS, sumLines, UNLOCK } from "./predictionText";

export type Target = { title: string; metres: number };
export const TARGETS: readonly Target[] = [{ title: "2k", metres: 2000 }, { title: "5k", metres: 5000 }];

/** Your predicted times. `refresh` changes when there's a new workout to count. */
export function usePredictions(refresh: unknown) {
  return useLoad(useCallback(async () => {
    const mine = await myPredictions();
    return new Map(TARGETS.map(({ metres }) => [metres, mine.predict(metres)]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refresh]));
}

export function PredictionCard({ target, predictions }: { target: Target; predictions: ReturnType<typeof usePredictions> }) {
  const colours = useColours();
  const [open, setOpen] = useState(false);
  const prediction = predictions.data?.get(target.metres) ?? null;
  const shown = prediction && isShowable(prediction) ? prediction : null;
  const failed = !prediction && predictions.error !== null;
  return (
    <View style={{ gap: space.caption, paddingHorizontal: space.screen, paddingBottom: space.card, borderRadius: radius.photo, borderWidth: size.hairline, borderColor: colours.records, backgroundColor: colours.recordsSoft }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Txt kind="metaStrong" colour="inkSecondary">{`${target.title} · Predicted today`}</Txt>
        <Press accessibilityLabel={shown ? `How we got your ${target.title} prediction` : "How predictions work"} onPress={() => setOpen(true)} style={{ width: size.tap, height: size.tap, alignItems: "center", justifyContent: "center", marginRight: -space.loose }}><Icon name="info" colour="records" /></Press>
      </View>
      {shown ? (
        <>
          <Txt kind="bigResult" colour="records">{shown.predictedTotalTimeFormatted}</Txt>
          <Txt kind="meta" colour="inkSecondary">{`${shown.predictedSplitFormatted ?? "—"} /500m · ${bandText(shown)}`}</Txt>
          {adviceOf(shown)[0] ? <Txt kind="meta" colour="inkSecondary">{adviceOf(shown)[0]}</Txt> : null}
        </>
      ) : !prediction && !failed ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.tight, minHeight: size.tap }}><ActivityIndicator color={colours.records} /><Txt kind="heading" colour="records">Calculating…</Txt></View>
      ) : (
        <>
          <Txt kind="bigResult" colour="records" accessibilityLabel="No prediction yet">—</Txt>
          <Txt kind="meta" colour="inkSecondary">{prediction ? emptyText(prediction) : "Couldn’t reach the server to work out your prediction."}</Txt>
          {failed ? <TextButton title="Try again" align="flex-start" busy={predictions.busy} onPress={() => void predictions.reload()} /> : null}
        </>
      )}
      {open ? <Explained title={target.title} prediction={prediction} shown={shown} onClose={() => setOpen(false)} /> : null}
    </View>
  );
}

function Explained({ title, prediction, shown, onClose }: { title: string; prediction: Prediction | null; shown: Prediction | null; onClose: () => void }) {
  const advice = prediction ? adviceOf(prediction) : [];
  return (
    <Sheet title={`${title} prediction`} onClose={onClose}>
      {shown ? (
        <>
          <View>
            <Txt kind="bigResult" colour="records">{shown.predictedTotalTimeFormatted}</Txt>
            <Txt kind="meta" colour="inkSecondary">{`${shown.predictedSplitFormatted ?? "—"} /500m · ${bandText(shown)}`}</Txt>
          </View>
          <Group header="How we got this">{sumLines(shown, title).map((line) => <Line key={line.label} {...line} />)}</Group>
          {heldNote(shown) ? <Txt kind="meta" colour="inkSecondary">{heldNote(shown)}</Txt> : null}
          <Group header="Confidence">{confidenceLines(shown).map((line) => <Line key={line.label} {...line} />)}</Group>
        </>
      ) : (
        <>
          <Txt>{UNLOCK}</Txt>
          <View><SectionTitle title="How it works" /><Panel><Txt kind="meta" colour="inkSecondary">{HOW_IT_WORKS}</Txt></Panel></View>
        </>
      )}
      {advice.length > 0 ? <View><SectionTitle title="How to improve it" /><Panel>{advice.map((line) => <Txt key={line} kind="meta" colour="inkSecondary">{line}</Txt>)}</Panel></View> : null}
      <Hint kind="meta">Worked out on your phone from every erg session in the last 30 days, and your all-out pieces from the last 90.</Hint>
      <TextButton title="Done" onPress={onClose} />
    </Sheet>
  );
}
