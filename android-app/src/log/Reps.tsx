import { useState } from "react";
import { View } from "react-native";
import { TextButton } from "@/design/Buttons";
import { Hint } from "@/design/Hint";
import { Icon } from "@/design/Icon";
import { Press } from "@/design/Press";
import { icon, size, space } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { typedTime } from "@/bests/BestsEditor";
import { duration } from "@/lib/format";
import { doubtfulReps, expectedReps, repsCaption, repsOf, splitFor, withRep, type Piece, type Rep } from "./draft";
import { NumberBox } from "./NumberBox";
import { digits, shownTime, typedMs } from "./typing";

/** Every rep read off the photos, folded away until the rower wants to check one. */
export function RepSplits({ piece, onChange }: { piece: Piece; onChange: (change: (piece: Piece) => Piece) => void }) {
  const [open, setOpen] = useState(false);
  const reps = repsOf(piece);
  const doubtful = doubtfulReps(piece);
  const caption = repsCaption(piece);
  return (
    <View>
      <Press accessibilityLabel={`Rep splits, ${reps.length} reps`} accessibilityHint={open ? "Hides the reps" : "Shows every rep so you can correct it"} accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)}
        style={{ flexDirection: "row", alignItems: "center", gap: space.tight, minHeight: size.tap }}>
        <Txt kind="row">Rep splits</Txt>
        <Txt kind="row" colour="inkSecondary" style={{ flex: 1 }}>{reps.length}</Txt>
        <Txt kind="metaStrong" colour="brand">{open ? "Hide" : "Show and edit"}</Txt>
        <View style={{ transform: [{ rotate: open ? "180deg" : "0deg" }] }}><Icon name="chevronDown" size={icon.small} colour="brand" /></View>
      </Press>
      {caption ? <Txt kind="label" colour="brand">{caption}</Txt> : null}
      {open ? (
        <View style={{ gap: space.tight, paddingTop: space.tight }}>
          <View importantForAccessibility="no-hide-descendants" style={{ flexDirection: "row", gap: space.chip }}>
            <Txt kind="label" colour="inkSecondary" style={{ width: size.repColumn }}>#</Txt>
            {["Time", "Metres", "/500m", "Rate"].map((title) => <Txt key={title} kind="label" colour="inkSecondary" style={{ flex: 1 }}>{title}</Txt>)}
          </View>
          {reps.map((rep, index) => <RepRow key={index} number={index + 1} rep={rep} check={doubtful.includes(index)} onChange={(next) => onChange((p) => withRep(p, index, next))} />)}
          <Hint>Changing a rep changes the piece’s totals. Numbers you change show as edited on the post.</Hint>
        </View>
      ) : null}
    </View>
  );
}

function RepRow({ number, rep, check, onChange }: { number: number; rep: Rep; check: boolean; onChange: (rep: Rep) => void }) {
  const [before, setBefore] = useState(rep);
  const box = { compact: true, onEnter: () => setBefore(rep), onUnreadable: () => onChange(before) };
  const put = (values: Partial<Rep> | null) => {
    if (values) onChange({ ...rep, ...values });
    return values !== null;
  };
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space.chip }}>
      <Txt kind="label" colour="inkFaint" style={{ width: size.repColumn }}>{number}</Txt>
      <NumberBox {...box} name={`Rep ${number}, time`} placeholder="0:00.0" decimal check={check} shown={shownTime(rep.timeMs)} tidy={(t) => typedTime(t, true)}
        onType={(text) => { const timeMs = typedMs(text); return put(timeMs ? { timeMs } : null); }} />
      <NumberBox {...box} name={`Rep ${number}, metres`} placeholder="m" check={check} shown={String(rep.distanceM)} tidy={(t) => digits(t, 5)} onType={(text) => put(Number(text) > 0 ? { distanceM: Number(text) } : null)} />
      <Txt colour="inkSecondary" numberOfLines={1} adjustsFontSizeToFit style={{ flex: 1 }}>{duration(splitFor(rep.distanceM, rep.timeMs))}</Txt>
      <NumberBox {...box} name={`Rep ${number}, rate`} placeholder="–" shown={rep.rate > 0 ? String(rep.rate) : ""} tidy={(t) => digits(t, 2)} onUnreadable={() => onChange({ ...rep, rate: 0 })} onType={(text) => put({ rate: Number(text) })} />
    </View>
  );
}

/** An interval workout whose photos don't show every rep. */
export function MissingReps({ piece, onAddPhoto }: { piece: Piece; onAddPhoto: () => void }) {
  const read = repsOf(piece).length;
  const expected = expectedReps(piece);
  const count = expected !== null ? `${Math.min(read, expected)} of ${expected} reps are on your photos` : read === 0 ? "No reps could be read off your photos" : `Not every rep is on your photos (${read} read)`;
  return (
    <View style={{ gap: space.caption }}>
      <Txt kind="row">{count}</Txt>
      <Txt kind="label" colour="inkSecondary">Have another photo of this workout? Scroll the monitor to the reps that are missing and add a photo of that screen. Without it, the post shows the summary only.</Txt>
      <TextButton title="Add photo" align="flex-start" onPress={onAddPhoto} />
    </View>
  );
}
