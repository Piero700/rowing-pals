import { CameraView, useCameraPermissions, type CameraType } from "expo-camera";
import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type ReactNode } from "react";
import { Linking, View } from "react-native";
import { GlassButton } from "@/design/Buttons";
import { Icon, type IconName } from "@/design/Icon";
import { Glass } from "@/design/Glass";
import { Press } from "@/design/Press";
import { useColours } from "@/design/theme";
import { camera, radius, size, space } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import type { Corner } from "@/lib/prefs";
import { shrink } from "./photoFiles";

/** Long enough for a camera that has just started to get its brightness and focus right. */
const SETTLE_MS = 700;
const START_LIMIT_MS = 8000;
const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

export type CameraHandle = {
  /** Takes a photo with the camera facing this way, turning to it first if need be. */
  take: (facing: CameraType) => Promise<string>;
};
type Props = { facing: CameraType; onFacing: (facing: CameraType) => void; onReady: (ready: boolean) => void; children?: ReactNode };

/** The camera, 3:4 upright: what you see is the photo. Says what to do when it can't be used. */
export const Camera = forwardRef<CameraHandle, Props>(function Camera({ facing, onFacing, onReady, children }, handle) {
  const colours = useColours();
  const [permission, ask] = useCameraPermissions();
  const [problem, setProblem] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const view = useRef<CameraView>(null);
  const live = useRef<CameraType | null>(null);
  const waiting = useRef<(() => void)[]>([]);
  const allowed = permission?.granted === true;
  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain) void ask();
    // Only when the screen opens: asking again is the button's job.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [permission === null]);
  useEffect(() => {
    live.current = null;
    onReady(false);
  }, [facing, attempt, onReady]);

  const started = () => {
    live.current = facing;
    setProblem(null);
    onReady(true);
    waiting.current.splice(0).forEach((go) => go());
  };
  useImperativeHandle(handle, () => ({
    take: async (way) => {
      if (live.current !== way) {
        const ready = new Promise<void>((go) => waiting.current.push(go));
        onFacing(way);
        await Promise.race([ready, wait(START_LIMIT_MS).then(() => Promise.reject(new Error("The camera didn’t start. Try again.")))]);
        await wait(SETTLE_MS);
      }
      const photo = await view.current?.takePictureAsync({ quality: 1, shutterSound: false });
      if (!photo) throw new Error("The camera didn’t return a photo. Try again.");
      return shrink(photo.uri, 0.7);
    },
  }), [onFacing]);

  return (
    <View style={{ width: "100%", aspectRatio: camera.aspect, borderRadius: radius.photo, overflow: "hidden", backgroundColor: colours.raised }}>
      {allowed ? (
        <CameraView key={attempt} ref={view} facing={facing} mode="picture" ratio="4:3" animateShutter={false} style={{ flex: 1 }} onCameraReady={started}
          onMountError={() => setProblem("The camera isn’t available right now. Close any other app using it, then try again.")} />
      ) : null}
      {children}
      {permission && !allowed ? (
        <CameraProblem text={permission.canAskAgain ? "Rowing Pals needs the camera to photograph the erg monitor and you." : "Camera access is off. Turn it on in your phone’s settings to take a photo."}
          button={permission.canAskAgain ? "Allow camera" : "Open settings"} onPress={() => void (permission.canAskAgain ? ask() : Linking.openSettings())} />
      ) : problem ? <CameraProblem text={problem} button="Try again" onPress={() => { setProblem(null); setAttempt(attempt + 1); }} /> : null}
    </View>
  );
});

function CameraProblem({ text, button, onPress }: { text: string; button: string; onPress: () => void }) {
  const colours = useColours();
  return (
    <View accessibilityLiveRegion="polite" style={{ position: "absolute", inset: 0, justifyContent: "center", gap: space.loose, padding: space.group, backgroundColor: colours.ground }}>
      <Txt style={{ textAlign: "center" }}>{text}</Txt>
      <GlassButton title={button} onPress={onPress} />
    </View>
  );
}

/** Where a small picture sits over the camera. */
export const cornerStyle = (corner: Corner) => ({
  position: "absolute", width: `${camera.insetShare * 100}%`, height: `${camera.insetShare * 100}%`,
  ...(corner.startsWith("top") ? { top: space.gap } : { bottom: space.gap }), ...(corner.endsWith("Leading") ? { left: space.gap } : { right: space.gap }),
}) as const;

export function RoundButton({ name, label, onPress, disabled }: { name: IconName; label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Press accessibilityLabel={label} onPress={onPress} disabled={disabled} style={{ opacity: disabled ? 0.45 : 1 }}>
      <Glass radius={radius.full} style={{ width: size.cameraButton, height: size.cameraButton, alignItems: "center", justifyContent: "center" }}><Icon name={name} /></Glass>
    </Press>
  );
}

export function Shutter({ label, busy, disabled, onPress }: { label: string; busy: boolean; disabled: boolean; onPress: () => void }) {
  const colours = useColours();
  return (
    <Press accessibilityLabel={label} accessibilityState={{ busy }} disabled={disabled || busy} onPress={onPress}
      style={{ width: size.shutter, height: size.shutter, borderRadius: radius.full, borderWidth: size.shutterEdge, borderColor: colours.ink, padding: size.shutterRing, opacity: disabled || busy ? 0.45 : 1 }}>
      <View style={{ flex: 1, borderRadius: radius.full, backgroundColor: colours.ink }} />
    </Press>
  );
}

/** Three equal places under the camera: left, the shutter, right. */
export function CameraControls({ left, shutter, right }: { left?: ReactNode; shutter: ReactNode; right?: ReactNode }) {
  return <View style={{ flexDirection: "row", alignItems: "center" }}>{[left, shutter, right].map((item, index) => <View key={index} style={{ flex: 1, alignItems: "center" }}>{item}</View>)}</View>;
}
