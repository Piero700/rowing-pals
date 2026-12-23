import type { CameraType } from "expo-camera";
import { useRef, useState } from "react";
import { messageFor } from "@web/auth/authService";
import { TextButton } from "@/design/Buttons";
import { Page } from "@/design/Page";
import { Photo } from "@/design/Photo";
import { useColours } from "@/design/theme";
import { radius } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { insetCorner } from "@/lib/prefs";
import { Camera, CameraControls, cornerStyle, RoundButton, Shutter, type CameraHandle } from "./Camera";

type Props = { onBack: () => void; onPhoto: (uri: string) => void; second?: { monitor: string; onSkip: () => void } };

/** One photo more: another monitor from Review, or the second photo of One at a time, with the monitor shown small. */
export function MonitorCamera({ onBack, onPhoto, second }: Props) {
  const colours = useColours();
  const camera = useRef<CameraHandle>(null);
  const [facing, setFacing] = useState<CameraType>("back");
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [corner] = insetCorner.use();
  const take = async () => {
    setBusy(true);
    setError(null);
    try {
      onPhoto(await camera.current!.take(facing));
    } catch (e) {
      setError(messageFor(e));
      setBusy(false);
    }
  };
  const flipped = facing === "back" ? "front" : "back";
  return (
    <Page title={second ? "Second photo" : "Add photo"} onBack={onBack} action={second ? <TextButton title="Skip" disabled={busy} onPress={second.onSkip} /> : null}>
      <Camera ref={camera} facing={facing} onFacing={setFacing} onReady={setReady}>
        {second ? <Photo url={second.monitor} label="The monitor photo you just took" style={[cornerStyle(corner), { borderRadius: radius.photoInset, borderWidth: 2, borderColor: colours.card }]} /> : null}
      </Camera>
      {error ? <Txt kind="meta" colour="error" accessibilityLiveRegion="polite">{error}</Txt> : <Txt kind="label" colour="inkSecondary">{second ? `${facing === "front" ? "Now your face" : "Now your surroundings"} · No time limit` : "Fill the frame with the monitor, or take any photo for the post"}</Txt>}
      <CameraControls left={<RoundButton name="flipCamera" label={`Switch to the ${flipped} camera`} disabled={busy || !ready} onPress={() => setFacing(flipped)} />}
        shutter={<Shutter label={second ? "Take second photo" : "Take photo"} busy={busy} disabled={!ready} onPress={() => void take()} />} />
    </Page>
  );
}
