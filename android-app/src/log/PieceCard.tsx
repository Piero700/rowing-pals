import { useState } from "react";
import { ScrollView, View } from "react-native";
import { typedTime } from "@/bests/BestsEditor";
import { TextButton } from "@/design/Buttons";
import { Icon } from "@/design/Icon";
import { Photo } from "@/design/Photo";
import { PhotoViewer } from "@/design/PhotoViewer";
import { Press } from "@/design/Press";
import { useColours } from "@/design/theme";
import { icon, radius, size, space } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { plural, watts } from "@/lib/format";
import { usePaceDisplay } from "@/lib/paceDisplay";
import { splitMsOfWatts } from "@web/coach/rules/workoutRules";
import { isTyped, PIECE_LABELS, photosOfPiece, repsAreComplete, splitsCaption, totalInDoubt, withDistance, withRate, withSplit, withTime, type Piece } from "./draft";
import { IntervalQuestion } from "./IntervalQuestion";
import { NumberBox } from "./NumberBox";
import { MissingReps, RepSplits } from "./Reps";
import { digits, oneDecimal, shownTime, typedMs } from "./typing";

const SPLITS = { least: 60_000, most: 599_900 };
type Change = (change: (piece: Piece) => Piece) => void;
type Props = { piece: Piece; isLead: boolean; onChange: Change; onAddPhoto: () => void; onRemove: (() => void) | null; onNotMonitor: (() => void) | null; onJoinAbove: (() => void) | null };

/** One piece on Review: its photos, its numbers, and what kind of piece it was. */
export function PieceCard({ piece, isLead, onChange, onAddPhoto, onRemove, onNotMonitor, onJoinAbove }: Props) {
  const colours = useColours();
  const typed = isTyped(piece);
  const unsure = piece.lowConfidence.length;
  const nothingRead = !typed && piece.distanceM === 0 && piece.timeMs === 0;
  const splits = splitsCaption(piece);
  return (
    <View style={{ gap: space.loose, padding: space.card, borderRadius: radius.card, borderWidth: size.hairline, borderColor: colours.cardEdge, backgroundColor: colours.card }}>
      {typed ? null : <PieceStrip uris={photosOfPiece(piece).map((photo) => photo.uri)} />}
      <Numbers piece={piece} onChange={onChange} />
      {nothingRead ? <Txt kind="label" colour="brand">The numbers couldn’t be read from this photo. Type them in.</Txt> : unsure > 0 ? <Txt kind="label" colour="brand">{`${plural(unsure, "value")} read with low confidence, so worth a check.`}</Txt> : null}
      {totalInDoubt(piece) ? <Txt kind="label" colour="brand">The monitor’s time, metres and split don’t add up. Check the time and metres against your photo.</Txt> : null}
      {splits ? <Txt kind="label" colour="brand">{splits}</Txt> : null}
      {typed ? null : <IntervalQuestion piece={piece} onChange={onChange} />}
      {piece.isInterval && !typed ? repsAreComplete(piece) ? <RepSplits piece={piece} onChange={onChange} /> : <MissingReps piece={piece} onAddPhoto={onAddPhoto} /> : null}
      <Labels piece={piece} onChange={onChange} />
      {isLead ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.chip }}>
          <Icon name="star" size={icon.small} colour="inkSecondary" />
          <Txt kind="labelStrong" colour="inkSecondary">Shown first on the feed</Txt>
        </View>
      ) : null}
      {onJoinAbove || onNotMonitor || onRemove ? (
        <View>
          {onJoinAbove ? <TextButton title="Same workout as the piece above" align="flex-start" onPress={onJoinAbove} /> : null}
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            {onNotMonitor ? <TextButton title="Not a monitor photo" onPress={onNotMonitor} /> : <View />}
            {onRemove ? <TextButton title="Remove piece" colour="error" onPress={onRemove} /> : null}
          </View>
        </View>
      ) : null}
    </View>
  );
}

function Numbers({ piece, onChange }: { piece: Piece; onChange: Change }) {
  const { display } = usePaceDisplay();
  /** The numbers when a box was entered: every keystroke is worked out from these, not from half a number. */
  const [before, setBefore] = useState(piece);
  const [keepSplit, setKeepSplit] = useState(false);
  const enter = { onEnter: () => setBefore(piece), onUnreadable: () => numbers(before) };
  const numbers = ({ distanceM, timeMs, splitMs }: Piece) => onChange((p) => ({ ...p, distanceM, timeMs, splitMs, wasEdited: true }));
  const doubt = totalInDoubt(piece);
  const has = (field: Piece["lowConfidence"][number]) => piece.lowConfidence.includes(field);
  const typeSplit = (text: string) => {
    const ms = display === "split" ? typedMs(text) : splitMsOfWatts(Number(text));
    if (ms === null || ms < SPLITS.least || ms > SPLITS.most) return false;
    setKeepSplit(true);
    numbers(withSplit(before, ms));
    return true;
  };
  return (
    <View style={{ gap: space.loose }}>
      <View style={{ flexDirection: "row", gap: space.gap }}>
        <NumberBox {...enter} label="Distance (m)" name="Distance in metres" placeholder="metres" check={has("distance") || doubt} shown={piece.distanceM > 0 ? String(piece.distanceM) : ""} tidy={(t) => digits(t, 6)}
          onType={(text) => {
            if (Number(text) <= 0) return false;
            numbers(withDistance(before, Number(text), keepSplit));
            return true;
          }} />
        <NumberBox {...enter} label="Time" name="Time" placeholder="0:00.0" decimal check={has("time") || doubt} shown={shownTime(piece.timeMs)} tidy={(t) => typedTime(t, true)}
          onType={(text) => {
            const ms = typedMs(text);
            if (ms === null) return false;
            setKeepSplit(false);
            numbers(withTime(before, ms));
            return true;
          }} />
      </View>
      <View style={{ flexDirection: "row", gap: space.gap }}>
        {display === "split"
          ? <NumberBox {...enter} label="Average /500m" name="Average split" placeholder="0:00.0" decimal shown={shownTime(piece.splitMs)} tidy={(t) => typedTime(t, true)} onType={typeSplit} />
          : <NumberBox {...enter} label="Average watts" name="Average watts" placeholder="watts" shown={piece.splitMs > 0 ? String(watts(piece.splitMs)) : ""} tidy={(t) => digits(t, 4)} onType={typeSplit} />}
        <NumberBox label="Stroke rate" name="Stroke rate" placeholder="rate" decimal check={has("rate")} shown={piece.rate > 0 ? String(piece.rate) : ""} tidy={oneDecimal} onEnter={() => setBefore(piece)} onUnreadable={() => onChange((p) => withRate(p, before.rate))}
          onType={(text) => {
            if (Number(text) <= 0) return false;
            onChange((p) => withRate(p, Number(text)));
            return true;
          }} />
      </View>
    </View>
  );
}

function Labels({ piece, onChange }: { piece: Piece; onChange: Change }) {
  const colours = useColours();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Kind of piece" style={{ flexDirection: "row", gap: space.chip }}>
      {PIECE_LABELS.map(({ value, name }) => {
        const on = piece.label === value;
        return (
          <Press key={value} accessibilityRole="radio" accessibilityLabel={name} accessibilityState={{ checked: on }} outer={{ flexGrow: 1 }} onPress={() => on || onChange((p) => ({ ...p, label: value, wasEdited: true }))}
            style={{ minHeight: size.tap, alignItems: "center", justifyContent: "center", paddingHorizontal: space.tight, borderRadius: radius.input, borderWidth: size.hairline, borderColor: on ? colours.brand : colours.line, backgroundColor: on ? colours.brandSoft : undefined }}>
            <Txt kind="labelStrong" colour={on ? "brand" : "inkSecondary"} numberOfLines={1}>{name}</Txt>
          </Press>
        );
      })}
    </View>
  );
}

function PieceStrip({ uris }: { uris: string[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const thumb = (uri: string, index: number, wide: boolean) => (
    <Press key={uri} accessibilityLabel={`Monitor photo ${index + 1} of ${uris.length}. Open full screen`} onPress={() => setOpen(index)}>
      <Photo url={uri} style={{ width: wide ? "100%" : size.segmentThumbWidth, height: size.segmentThumb, borderRadius: radius.photoInset }} />
    </Press>
  );
  return (
    <View style={{ gap: space.caption }}>
      {uris.length === 1 ? thumb(uris[0], 0, true) : <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.tight }}>{uris.map((uri, index) => thumb(uri, index, false))}</ScrollView>}
      {uris.length > 1 ? <Txt kind="label" colour="inkSecondary">{plural(uris.length, "photo")}</Txt> : null}
      {open !== null ? <PhotoViewer urls={uris} start={open} onClose={() => setOpen(null)} /> : null}
    </View>
  );
}
