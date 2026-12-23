import * as Sharing from "expo-sharing";
import { useRef, useState, type ComponentRef } from "react";
import { View } from "react-native";
import { captureRef } from "react-native-view-shot";
import { PrimaryButton } from "@/design/Buttons";
import { Photo } from "@/design/Photo";
import { Sheet } from "@/design/Sheet";
import { palettes, radius, space } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { fullMoment } from "@/lib/dates";
import { duration, metres, pace } from "@/lib/format";

type Props = { photo: string | null; name: string; title: string; postedAt: string; lead: { distanceM: number; timeMs: number; splitMs: number | null }; onClose: () => void };

/** A picture of the workout to send to any app. It is always in the dark colours, whatever the app is in. */
export function ShareSheet({ photo, name, title, postedAt, lead, onClose }: Props) {
  const card = useRef<ComponentRef<typeof View>>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dark = palettes.dark;
  const share = async () => {
    setBusy(true);
    setError(null);
    try {
      const file = await captureRef(card, { format: "png", quality: 1 });
      await Sharing.shareAsync(file, { mimeType: "image/png", dialogTitle: "Share workout" });
    } catch {
      setError("Couldn’t make the picture. Try again.");
    } finally {
      setBusy(false);
    }
  };
  const figure = (label: string, value: string) => (
    <View style={{ flex: 1 }}>
      <Txt kind="label" allowFontScaling={false} style={{ color: dark.inkSecondary }}>{label}</Txt>
      <Txt kind="heading" allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={{ color: dark.ink }}>{value}</Txt>
    </View>
  );
  return (
    <Sheet title="Share workout" onClose={onClose}>
      <View ref={card} collapsable={false} style={{ alignSelf: "center", width: "80%", aspectRatio: 4 / 5, borderRadius: radius.card, overflow: "hidden", backgroundColor: dark.ground }}>
        <Photo url={photo} style={{ flex: 1, backgroundColor: dark.raised }} />
        <View style={{ position: "absolute", top: space.loose, left: space.loose, paddingHorizontal: space.gap, paddingVertical: space.caption, borderRadius: radius.full, backgroundColor: dark.photoGlass }}>
          <Txt kind="metaStrong" allowFontScaling={false} style={{ color: dark.ink }}>Rowing Pals</Txt>
        </View>
        <View style={{ gap: space.tight, padding: space.section }}>
          <Txt kind="label" allowFontScaling={false} style={{ color: dark.inkSecondary }}>{`${title} · ${fullMoment(new Date(postedAt))}`}</Txt>
          <Txt kind="name" allowFontScaling={false} numberOfLines={1} style={{ color: dark.ink }}>{name}</Txt>
          <View style={{ flexDirection: "row", gap: space.tight }}>
            {figure("Distance", metres(lead.distanceM))}
            {figure("Time", duration(lead.timeMs))}
            {figure("/500m", pace(lead.splitMs, "split"))}
          </View>
        </View>
      </View>
      {error ? <Txt colour="error">{error}</Txt> : null}
      <PrimaryButton title="Share" onPress={() => void share()} busy={busy} />
    </Sheet>
  );
}
