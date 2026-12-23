import { useEffect, useState } from "react";
import { BackHandler, View } from "react-native";
import { joinClub, joinWithCode } from "@web/setup/setupService";
import { AuthFrame } from "@/auth/AuthFrame";
import { useAction } from "@/auth/useAction";
import { blocksSaving, parsed, rowsFrom, type BestRow } from "@/bests/bestRow";
import { BestsEditor } from "@/bests/BestsEditor";
import { saveBests } from "@/bests/bestService";
import { InviteCodeSheet } from "@/club/InviteCodeSheet";
import { useCoachNotice } from "@/club/useCoachNotice";
import { PrimaryButton, TextButton } from "@/design/Buttons";
import { Choice } from "@/design/Choice";
import { Segmented } from "@/design/Segmented";
import { Sheet } from "@/design/Sheet";
import { space } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { useSession } from "@/lib/session";
import { getSupabase } from "@/lib/supabase";
import { ClubPicker } from "./ClubPicker";
import type { FoundClub } from "./clubService";

export const SIDES = ["stroke", "bow", "both", "cox"] as const;
export const SIDE_NAMES = ["Stroke side", "Bow side", "Both", "Cox"] as const;
type Step = "club" | "about" | "bests";

/** First-time setup: a club, who you are, and your current bests. Nothing is saved until the last button. */
export function Onboarding({ userId, onDone }: { userId: string; onDone: () => Promise<void> }) {
  const { signOut } = useSession();
  const { busy, error, setError, run } = useAction();
  const [step, setStep] = useState<Step>("club");
  const [club, setClub] = useState<FoundClub | null>(null);
  /** Joined already with a code, so there is nothing to join at the end. */
  const [joined, setJoined] = useState<string | null>(null);
  const notice = useCoachNotice();
  const [askingCode, setAskingCode] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [coachOnly, setCoachOnly] = useState(false);
  const [gender, setGender] = useState(0);
  const [level, setLevel] = useState(0);
  const [side, setSide] = useState(-1);
  const [bests, setBests] = useState<BestRow[]>(() => rowsFrom([]));

  const go = (next: Step) => {
    setError(null);
    setStep(next);
  };
  useEffect(() => {
    if (step === "club") return;
    const listening = BackHandler.addEventListener("hardwareBackPress", () => {
      setStep(step === "bests" ? "about" : "club");
      return true;
    });
    return () => listening.remove();
  }, [step]);

  const chooseClub = (chosen: FoundClub, action: string) => run(() => notice.ask(chosen, action, () => {
    setJoined(null);
    go("about");
  }));
  const enterCode = async (found: { id: string; name: string }, code: string) => {
    await notice.ask(found, `Join ${found.name}`, () => void run(async () => {
      await joinWithCode(getSupabase(), code);
      setJoined(found.name);
      setClub(null);
      go("about");
    }));
    setAskingCode(false);
  };

  const finish = () => run(async () => {
    const client = getSupabase();
    if (club && !joined && (await joinClub(client, club.id)) === "invite_only") throw new Error(`${club.name} is invitation only. Ask an admin for the club’s code.`);
    const { error: failed } = await client.from("profiles").update({
      gender: coachOnly ? null : (["M", "F"] as const)[gender],
      category: (["novice", "senior"] as const)[level],
      is_rower: !coachOnly,
      ...(coachOnly ? {} : (side < 0 ? {} : { side: SIDES[side] })),
      onboarded_at: new Date().toISOString(),
    }).eq("id", userId);
    if (failed) throw failed;
    const typed = coachOnly ? [] : bests.flatMap((row) => parsed(row) ?? []);
    // They can be added again in Settings, so a failure here doesn't stop anyone getting in.
    if (typed.length > 0) await saveBests(client, userId, typed, []).catch(() => undefined);
    await onDone();
  });

  const shownError = error ? <Txt kind="meta" colour="error" accessibilityLiveRegion="polite">{error}</Txt> : null;

  if (step === "about") {
    return (
      <AuthFrame eyebrow="Set up your crew" title="About you" onBack={() => go("club")} backLabel="Back to clubs"
        note={coachOnly ? null : "Tests are ranked by gender and level, so every rower is compared fairly. You can change these any time in Settings."}
        foot={<PrimaryButton title={coachOnly ? "Start" : "Next"} busy={busy} onPress={() => (coachOnly ? void finish() : go("bests"))} />}>
        <View style={{ gap: space.tight }}>
          <Txt kind="section" colour="inkSecondary">How will you use Rowing Pals?</Txt>
          <Choice title="I row" detail="Log sessions and appear on leaderboards." selected={!coachOnly} onPress={() => setCoachOnly(false)} />
          <Choice title="I’m a coach" detail="Coach a club. You won’t log sessions or appear on any leaderboard." selected={coachOnly} onPress={() => setCoachOnly(true)} />
        </View>
        {coachOnly ? (
          <Txt kind="meta" colour="inkSecondary">No gender or level needed, and you won’t have a Log button. Once a club makes you a coach, your coaching tools are at rowingpals.com/coach.</Txt>
        ) : (
          <>
            <Labelled label="Gender"><Segmented label="Gender" options={["Male", "Female"]} selected={gender} onSelect={setGender} /></Labelled>
            <Labelled label="Level" note="Novice means you’re in your first season."><Segmented label="Level" options={["Novice", "Senior"]} selected={level} onSelect={setLevel} /></Labelled>
            <Labelled label="Side" note="The side you row on in a pair, four or eight, or Cox if you cox. Your coach sees it when they seat you.">
              <Segmented label="Side" options={SIDE_NAMES} selected={side} onSelect={setSide} />
            </Labelled>
          </>
        )}
        {shownError}
      </AuthFrame>
    );
  }
  if (step === "bests") {
    const any = bests.some((row) => parsed(row) !== null);
    return (
      <AuthFrame eyebrow="Set up your crew" title="Your bests" onBack={() => go("about")} backLabel="Back to About you"
        note="Know your current 2k or 5k? Add them, and any other bests, so your predicted times start from where you are. You can skip this and add them later in Settings."
        foot={<PrimaryButton title={club || joined ? "Start rowing" : "Start without a club"} busy={busy} disabled={bests.some(blocksSaving)} onPress={finish} />}>
        <BestsEditor rows={bests} onChange={setBests} />
        <Txt kind="meta" colour="inkSecondary">For your predictions they count for 30 days, fading as your own all-out pieces come in. A standard test, like a 2k, also goes on its leaderboard, marked Entered; it never counts as a PB.</Txt>
        {any ? null : <Txt kind="meta" colour="inkSecondary">Nothing to add? Leave these empty.</Txt>}
        {shownError}
      </AuthFrame>
    );
  }
  const action = !club ? "Choose a club" : club.policy === "open" ? `Continue with ${club.name}` : club.policy === "approval" ? `Request to join ${club.name}` : "Invitation only: use a code";
  return (
    <AuthFrame eyebrow="Set up your crew" title="Find your club" onBack={() => setLeaving(true)} backLabel="Back to sign in"
      note="Your club powers your feed and team rankings. You can also continue without one."
      foot={<PrimaryButton title={action} busy={busy} disabled={!club || club.policy === "invite"} onPress={() => club && void chooseClub(club, action)} />}>
      <ClubPicker selected={club} onSelect={setClub} />
      <View>
        <TextButton title="Have an invite code?" onPress={() => {
          setError(null);
          setAskingCode(true);
        }} />
        <TextButton title="I’m not in a club" onPress={() => {
          setClub(null);
          go("about");
        }} />
      </View>
      {shownError}
      {notice.sheet}
      {askingCode ? <InviteCodeSheet onFound={enterCode} onClose={() => setAskingCode(false)} /> : null}
      {leaving ? (
        <Sheet title="Back to sign in?" onClose={() => setLeaving(false)}>
          <Txt colour="inkSecondary">You’ll be signed out. Your account is kept, so sign in again any time to finish setting up.</Txt>
          <PrimaryButton title="Stay" onPress={() => setLeaving(false)} />
          <TextButton title="Sign out" onPress={() => void signOut()} />
        </Sheet>
      ) : null}
    </AuthFrame>
  );
}

function Labelled({ label, note, children }: { label: string; note?: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: space.chip }}>
      <Txt kind="label" colour="inkSecondary">{label}</Txt>
      {children}
      {note ? <Txt kind="meta" colour="inkSecondary">{note}</Txt> : null}
    </View>
  );
}
