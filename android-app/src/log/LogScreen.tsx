import { useFocusEffect } from "expo-router";
import type { CameraType } from "expo-camera";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, BackHandler, View } from "react-native";
import { messageFor } from "@web/auth/authService";
import { splitText } from "@web/coach/rules/workoutRules";
import { GlassButton, TextButton } from "@/design/Buttons";
import { Glass } from "@/design/Glass";
import { GroupToggle } from "@/design/Grouped";
import { Icon } from "@/design/Icon";
import { goBack, Page } from "@/design/Page";
import { Photo } from "@/design/Photo";
import { Press } from "@/design/Press";
import { Segmented } from "@/design/Segmented";
import { OptionSheet } from "@/design/Select";
import { useColours } from "@/design/theme";
import { icon, radius, size, space } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { captureMode, CORNERS, insetCorner, selfieByDefault } from "@/lib/prefs";
import { getSupabase } from "@/lib/supabase";
import { Camera, CameraControls, cornerStyle, RoundButton, Shutter, type CameraHandle } from "./Camera";
import { LogHelp } from "./LogHelp";
import { MonitorCamera } from "./MonitorCamera";
import { chooseFromLibrary } from "./photoFiles";
import { ReviewScreen } from "./ReviewScreen";
import { todaysWorkouts, type TodaysWorkout } from "./todaysWorkouts";
import type { ReviewStart } from "./useReview";

type Stage = { at: "camera" } | { at: "second"; monitor: string } | { at: "review"; start: ReviewStart };

/** Log: photograph the monitor and yourself, choose photos, or type it in; then Review. */
export function LogScreen({ workoutId }: { workoutId?: string }) {
  const [stage, setStage] = useState<Stage>({ at: "camera" });
  const [workouts, setWorkouts] = useState<TodaysWorkout[]>([]);
  const [chosen, setChosen] = useState(0);
  const [linked, setLinked] = useState(true);
  const workout = linked ? workouts[chosen] ?? null : null;
  useEffect(() => {
    todaysWorkouts(getSupabase()).then((all) => setWorkouts(workoutId ? all.filter((one) => one.id === workoutId) : all), () => undefined);
  }, [workoutId]);
  const toCamera = useCallback(() => setStage({ at: "camera" }), []);
  const review = (start: Omit<ReviewStart, "workout">) => setStage({ at: "review", start: { ...start, workout } });
  const live = (monitor: string, selfie: string | null) => review({ photos: [{ uri: monitor, takenAt: Date.now() }], selfie, isLive: true });
  // Review looks after Back itself; from the second photo it goes to the first.
  useFocusEffect(useCallback(() => {
    if (stage.at !== "second") return undefined;
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      toCamera();
      return true;
    });
    return () => back.remove();
  }, [stage.at, toCamera]));

  if (stage.at === "review") return <ReviewScreen start={stage.start} onBack={toCamera} onPosted={goBack} />;
  if (stage.at === "second") return <MonitorCamera onBack={toCamera} onPhoto={(uri) => live(stage.monitor, uri)} second={{ monitor: stage.monitor, onSkip: () => live(stage.monitor, null) }} />;
  return (
    <FirstPhotos onLive={live} onSecond={(monitor) => setStage({ at: "second", monitor })} onOther={(photos) => review({ photos, selfie: null, isLive: false })}
      panel={workouts.length > 0 ? <WorkoutPanel workouts={workouts} chosen={chosen} onChoose={setChosen} linked={linked} onLinked={setLinked} /> : null} />
  );
}

type FirstProps = { onLive: (monitor: string, selfie: string | null) => void; onSecond: (monitor: string) => void; onOther: (photos: ReviewStart["photos"]) => void; panel: ReactNode };
function FirstPhotos({ onLive, onSecond, onOther, panel }: FirstProps) {
  const colours = useColours();
  const camera = useRef<CameraHandle>(null);
  const [facing, setFacing] = useState<CameraType>("back");
  const [ready, setReady] = useState(false);
  const [monitor, setMonitor] = useState<string | null>(null);
  const [busy, setBusy] = useState<"photo" | "library" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selfie, setSelfie] = useState(selfieByDefault.get() === "on");
  const [mode, setMode] = captureMode.use();
  const [corner, setCorner] = insetCorner.use();
  const [open, setOpen] = useState<"help" | "corner" | null>(null);
  useEffect(() => {
    void selfieByDefault.ready.then(() => setSelfie(selfieByDefault.get() === "on"));
  }, []);
  const together = selfie && mode === "together";
  const failed = (e: unknown) => {
    setError(messageFor(e));
    setMonitor(null);
    setFacing("back");
    setBusy(null);
  };
  const shoot = async () => {
    setBusy("photo");
    setError(null);
    try {
      const first = await camera.current!.take("back");
      if (!together) return selfie ? onSecond(first) : onLive(first, null);
      setMonitor(first);
      onLive(first, await camera.current!.take("front"));
    } catch (e) {
      failed(e);
    }
  };
  const library = async () => {
    setBusy("library");
    setError(null);
    try {
      const { photos, lost } = await chooseFromLibrary();
      if (photos.length > 0) return onOther(photos);
      if (lost > 0) setError("Those photos couldn’t be opened. Try others, or take a new one.");
      setBusy(null);
    } catch (e) {
      failed(e);
    }
  };
  const caption = monitor ? "Now you: look at the front camera" : !selfie ? "Monitor only · No time limit" : together ? "The monitor, then you · One tap" : "Monitor first · No time limit";
  return (
    <Page title="Log workout" action={<TextButton title="Help" onPress={() => setOpen("help")} />}>
      <View style={{ gap: space.gap }}>
        <Camera ref={camera} facing={facing} onFacing={setFacing} onReady={setReady}>
          {monitor ? <Photo url={monitor} label="The monitor photo you just took" style={[cornerStyle(corner), { borderRadius: radius.photoInset, borderWidth: 2, borderColor: colours.card }]} />
            : together ? (
              <Press accessibilityLabel="Your photo goes here" accessibilityHint="Press and hold to move it to another corner" onLongPress={() => setOpen("corner")} outer={cornerStyle(corner)}
                style={{ height: "100%", alignItems: "center", justifyContent: "center", gap: space.caption, borderRadius: radius.photoInset, borderWidth: 2, borderColor: colours.card, backgroundColor: colours.photoGlass }}>
                <Icon name="profile" size={icon.large} colour="onPhoto" /><Txt kind="label" colour="onPhoto">You</Txt>
              </Press>
            ) : null}
          {panel && !monitor ? <View style={{ position: "absolute", left: space.gap, right: space.gap, ...(corner.startsWith("bottom") ? { top: space.gap } : { bottom: space.gap }) }}>{panel}</View> : null}
        </Camera>
        {error ? <Txt kind="meta" colour="error" accessibilityLiveRegion="polite">{error}</Txt> : null}
        <View style={{ marginHorizontal: -space.card }}><GroupToggle label="Selfie" detail={caption} value={selfie} disabled={busy !== null} onChange={setSelfie} /></View>
        {selfie ? <Segmented label="How the two photos are taken" options={["Together", "One at a time"]} selected={mode === "together" ? 0 : 1} onSelect={(i) => busy || setMode(i === 0 ? "together" : "oneAtATime")} /> : null}
        <GlassButton title="Enter session manually" disabled={busy !== null} leading={<Icon name="plus" size={icon.small} />} onPress={() => onOther([])} />
      </View>
      <CameraControls shutter={<Shutter label={together ? "Take both photos" : "Take photo"} busy={busy === "photo"} disabled={!ready || busy !== null} onPress={() => void shoot()} />}
        right={busy === "library" ? <ActivityIndicator color={colours.ink} style={{ height: size.cameraButton }} /> : <RoundButton name="photo" label="Choose from library" disabled={busy !== null} onPress={() => void library()} />} />
      {open === "help" ? <LogHelp onClose={() => setOpen(null)} /> : null}
      {open === "corner" ? <OptionSheet title="Small photo’s corner" options={CORNERS} value={corner} onChange={setCorner} onClose={() => setOpen(null)} /> : null}
    </Page>
  );
}

type PanelProps = { workouts: readonly TodaysWorkout[]; chosen: number; onChoose: (index: number) => void; linked: boolean; onLinked: (on: boolean) => void };
/** Today's workout over the camera, and whether this session is for it. */
function WorkoutPanel({ workouts, chosen, onChoose, linked, onLinked }: PanelProps) {
  const [open, setOpen] = useState(false);
  const { title, badge, rate, targetSplitMs } = workouts[chosen];
  const detail = [rate ? `Rate ${rate}` : null, targetSplitMs ? `${rate ? "split" : "Split"} ${splitText(targetSplitMs)}` : null].filter(Boolean).join(" · ");
  const several = workouts.length > 1;
  return (
    <Glass radius={radius.input} style={{ paddingTop: space.gap }}>
      <Press disabled={!several} accessibilityLabel={`Today’s workout, ${title}, ${badge}${several ? ". Choose another" : ""}`} onPress={() => setOpen(true)} style={{ paddingHorizontal: space.card }}>
        <Txt kind="labelStrong" colour="brand">Today’s workout</Txt>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.caption }}>
          <Txt kind="row" numberOfLines={1} style={{ flexShrink: 1 }}>{`${title} · ${badge}`}</Txt>
          {several ? <Icon name="chevronUpDown" size={icon.small} colour="inkSecondary" /> : null}
        </View>
        {detail ? <Txt kind="meta" colour="inkSecondary">{detail}</Txt> : null}
      </Press>
      <GroupToggle label="Link this session" value={linked} onChange={onLinked} />
      {open ? <OptionSheet title="Today’s workouts" options={workouts.map((workout, index) => ({ value: index, name: workout.title }))} value={chosen} onChange={onChoose} onClose={() => setOpen(false)} /> : null}
    </Glass>
  );
}
