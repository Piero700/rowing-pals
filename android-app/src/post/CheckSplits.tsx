import { useCallback, useState } from "react";
import { ActivityIndicator } from "react-native";
import { useAction } from "@/auth/useAction";
import { typedTime } from "@/bests/BestsEditor";
import { PrimaryButton, TextButton } from "@/design/Buttons";
import { Group, GroupButton, GroupField, GroupNote, GroupRow } from "@/design/Grouped";
import { Hint } from "@/design/Hint";
import { MessageCard } from "@/design/MessageCard";
import { goBack, Page } from "@/design/Page";
import { useColours } from "@/design/theme";
import { Txt } from "@/design/Txt";
import { duration, metres } from "@/lib/format";
import { tellPosts } from "@/lib/postEvents";
import { getSupabase, rowsOf } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import { currentViewer } from "@/lib/viewer";
import { splitFor, type Rep } from "@/log/draft";
import { clubTests } from "@/log/testService";
import { STANDARD_TESTS } from "@/log/tests";
import { digits, shownTime } from "@/log/typing";
import { correction, repIn, type PostedSplits, type TypedRep } from "./splits";

type Stored = { id: string; position: number; distance_m: number; time_ms: number; rate: number | null; is_interval: boolean | null; rep_times_ms: number[] | null; rep_distances_m: number[] | null; rep_rates: number[] | null };

async function load(id: string): Promise<PostedSplits> {
  const viewer = await currentViewer();
  const [post, tests] = await Promise.all([
    getSupabase().from("sessions").select("is_ranked, segments(id, position, distance_m, time_ms, rate, is_interval, rep_times_ms, rep_distances_m, rep_rates)").eq("id", id).single().then((answer) => rowsOf<{ is_ranked: boolean | null; segments: Stored[] }>(answer)),
    clubTests(viewer.clubId),
  ]);
  const piece = [...post.segments].sort((a, b) => a.position - b.position)[0];
  if (!piece) throw new Error("This post has no pieces to check.");
  const distances = piece.rep_distances_m ?? [];
  const reps = piece.is_interval ? (piece.rep_times_ms ?? []).slice(0, distances.length).map((timeMs, i) => ({ timeMs, distanceM: distances[i], rate: piece.rep_rates?.[i] ?? 0 })) : [];
  const whole = { distanceM: piece.distance_m, timeMs: piece.time_ms, rate: Math.round(piece.rate ?? 0) };
  return { segmentId: piece.id, isInterval: reps.length > 0, isRanked: post.is_ranked === true, reps: reps.length > 0 ? reps : [whole], tests: [...STANDARD_TESTS, ...tests] };
}

/** Check your splits: a post someone else made for you, rowing in turns, opened to correct its numbers. */
export function CheckSplits({ id }: { id: string }) {
  const colours = useColours();
  const { data, error, reload } = useLoad(useCallback(() => load(id), [id]));
  if (data) return <Form id={id} posted={data} />;
  return (
    <Page title="Check your splits">
      {error ? <MessageCard title="Couldn’t load your splits" body={error}><PrimaryButton title="Try again" onPress={() => void reload()} /></MessageCard> : <ActivityIndicator accessibilityLabel="Loading" color={colours.ink} />}
    </Page>
  );
}

const splitText = (rep: Pick<Rep, "distanceM" | "timeMs">) => `${duration(splitFor(rep.distanceM, rep.timeMs))} /500m`;

function Form({ id, posted }: { id: string; posted: PostedSplits }) {
  const [reps, setReps] = useState<TypedRep[]>(() => posted.reps.map((rep, i) => ({ id: i, time: shownTime(rep.timeMs), metres: String(rep.distanceM), rate: rep.rate })));
  const { busy, error, run } = useAction();
  const change = (rep: TypedRep, values: Partial<TypedRep>) => setReps((held) => held.map((one) => (one.id === rep.id ? { ...one, ...values } : one)));
  const read = reps.flatMap((rep) => repIn(rep) ?? []);
  const isComplete = read.length === reps.length;
  const isChanged = JSON.stringify(read) !== JSON.stringify(posted.reps);
  const total = { distanceM: read.reduce((sum, rep) => sum + rep.distanceM, 0), timeMs: read.reduce((sum, rep) => sum + rep.timeMs, 0) };
  const save = () => run(async () => {
    rowsOf(await getSupabase().rpc("correct_turns_session", correction(id, posted, read)));
    tellPosts({ kind: "corrected", id });
    goBack();
  });
  return (
    <Page title="Check your splits" action={<TextButton title="Save" busy={busy} disabled={!isComplete || !isChanged} onPress={() => void save()} />}>
      <Hint>Fix any rep the monitor or the order got wrong, or remove one you didn’t row.</Hint>
      {reps.map((rep, i) => {
        const name = posted.isInterval ? `Rep ${i + 1}` : "Piece";
        const numbers = repIn(rep);
        return (
          <Group key={rep.id} header={name}>
            <GroupField label="Time" accessibilityLabel={`${name}, time`} placeholder="1:45.0" keyboardType="decimal-pad" value={rep.time} onChangeText={(text) => change(rep, { time: typedTime(text, true) })} />
            <GroupField label="Metres" accessibilityLabel={`${name}, metres`} placeholder="500" keyboardType="number-pad" value={rep.metres} onChangeText={(text) => change(rep, { metres: digits(text, 6) })} />
            <GroupRow label="Split"><Txt colour="inkSecondary">{numbers ? splitText(numbers) : "–"}</Txt></GroupRow>
            {reps.length > 1 ? <GroupButton title="Remove rep" destructive disabled={busy} onPress={() => setReps((held) => held.filter((one) => one.id !== rep.id))} /> : null}
          </Group>
        );
      })}
      <Group header="Session total">
        <GroupRow label="Total"><Txt colour="inkSecondary">{`${metres(total.distanceM)} · ${duration(total.timeMs)}`}</Txt></GroupRow>
        <GroupRow label="Split"><Txt colour="inkSecondary">{total.distanceM > 0 ? splitText(total) : "–"}</Txt></GroupRow>
      </Group>
      {isComplete ? null : <GroupNote error>Every rep needs a time and metres.</GroupNote>}
      {error ? <GroupNote error>{error}</GroupNote> : null}
    </Page>
  );
}
