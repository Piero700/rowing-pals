import * as Sharing from "expo-sharing";
import { useCallback, useEffect, useRef, useState, type ComponentRef } from "react";
import { ActivityIndicator, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { captureRef } from "react-native-view-shot";
import { useAction } from "@/auth/useAction";
import { GlassButton, IconButton, PrimaryButton, TextButton } from "@/design/Buttons";
import { DateField } from "@/design/DateField";
import { Group } from "@/design/Grouped";
import { Icon } from "@/design/Icon";
import { goBack } from "@/design/Page";
import { Pager } from "@/design/Pager";
import { Press } from "@/design/Press";
import { OptionSheet } from "@/design/Select";
import { Sheet } from "@/design/Sheet";
import { useColours } from "@/design/theme";
import { icon, profile, radius, size, space } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { dayDate, isoDay } from "@/lib/dates";
import { useLoad } from "@/lib/useLoad";
import { currentViewer } from "@/lib/viewer";
import { choosePhoto, removePhoto, savedPhotos, type PagePhotos } from "./wrappedPhotos";
import { PAGE_NAMES, pagesFor, type WrappedPage } from "./wrappedPages";
import { WrappedPageCard } from "./WrappedPageCard";
import { customPeriod, daysIn, defaultPeriod, LONGEST_DAYS, periodsFrom, type Period } from "./wrappedRules";
import { clubTerms, loadSeason } from "./wrappedService";

/** The last 30 days, today included. */
function lastDays(): [string, string] {
  const now = new Date();
  return [isoDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29)), isoDay(now)];
}

export function WrappedScreen({ termId }: { termId?: string }) {
  const colours = useColours();
  const insets = useSafeAreaInsets();
  const [period, setPeriod] = useState<Period | null>(null);
  const [open, setOpen] = useState<"periods" | "dates" | null>(null);
  const start = useCallback(async () => {
    const [viewer, terms] = await Promise.all([currentViewer(), clubTerms()]);
    const today = isoDay(new Date());
    const periods = periodsFrom(terms, today);
    setPeriod((chosen) => chosen ?? periods.find((p) => p.termId === termId) ?? defaultPeriod(periods, today) ?? customPeriod(...lastDays()));
    return { viewer, periods };
  }, [termId]);
  const { data, error, reload } = useLoad(start);
  const periods = data?.periods ?? [];
  return (
    <View style={{ flex: 1, gap: space.loose, backgroundColor: colours.ground, paddingTop: insets.top, paddingHorizontal: space.screen, paddingBottom: space.loose + insets.bottom }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.gap, minHeight: size.header }}>
        <IconButton name="chevronLeft" label="Back" onPress={goBack} />
        <Txt kind="heading" accessibilityRole="header">Season Wrapped</Txt>
      </View>
      {data ? (
        <Press onPress={() => setOpen("periods")} accessibilityLabel={`Season: ${period?.title ?? "none"}. Change`}
          style={{ flexDirection: "row", alignItems: "center", gap: space.tight, minHeight: size.listRow, paddingHorizontal: space.card, borderRadius: radius.input, borderWidth: size.hairline, borderColor: colours.line, backgroundColor: colours.card }}>
          <View style={{ flex: 1 }}>
            <Txt kind="row">{period?.title ?? "Choose a season"}</Txt>
            <Txt kind="meta" colour="inkSecondary">{periods.length === 0 ? "Your club has no terms yet: choose your own dates." : "Your club’s terms, or your own dates"}</Txt>
          </View>
          <Icon name="chevronUpDown" size={icon.small} colour="inkSecondary" />
        </Press>
      ) : null}
      {data && period ? <SeasonPages key={period.id} period={period} name={data.viewer.displayName} userId={data.viewer.userId} /> : <Waiting error={error} onRetry={reload} />}
      {open === "periods" ? (
        <OptionSheet title="Season" value={period?.id} onClose={() => setOpen((now) => (now === "periods" ? null : now))}
          options={[...periods.map((p) => ({ value: p.id, name: p.title })), { value: period?.termId === null ? period.id : "own", name: "Your dates…" }]}
          onChange={(id) => {
            const term = periods.find((p) => p.id === id);
            if (term) setPeriod(term);
            else setOpen("dates");
          }} />
      ) : null}
      {open === "dates" ? <DatesSheet from={period?.termId === null ? period : null} onClose={() => setOpen(null)} onChoose={(chosen) => { setPeriod(chosen); setOpen(null); }} /> : null}
    </View>
  );
}

function Waiting({ error, onRetry }: { error: string | null; onRetry: () => Promise<void> }) {
  const colours = useColours();
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: space.tight }}>
      {error ? <><Txt kind="meta" colour="inkSecondary" style={{ textAlign: "center" }}>{`Couldn’t work out this season. ${error}`}</Txt><TextButton title="Try again" onPress={() => void onRetry()} /></> : <ActivityIndicator color={colours.ink} />}
    </View>
  );
}

function SeasonPages({ period, name, userId }: { period: Period; name: string; userId: string }) {
  const { data: season, error, reload } = useLoad(useCallback(() => loadSeason(period), [period]));
  const [page, setPage] = useState(0);
  const [photos, setPhotos] = useState<PagePhotos>({});
  const [box, setBox] = useState({ width: 0, height: 0 });
  const cards = useRef<Partial<Record<WrappedPage, ComponentRef<typeof View> | null>>>({});
  const photo = useAction();
  const share = useAction();
  useEffect(() => {
    try {
      setPhotos(savedPhotos(userId, period.id));
    } catch {
      // The pages show without the photos.
    }
  }, [period.id, userId]);
  if (!season) return <Waiting error={error} onRetry={reload} />;
  const pages = pagesFor(season);
  const current = pages[page] ?? pages[0];
  const soFar = isoDay(new Date()) <= period.endsOn;
  const scale = Math.min(box.width / profile.wrappedWidth, (box.height - space.group) / profile.wrappedHeight, 1);
  const pick = () => photo.run(async () => {
    const uri = await choosePhoto(userId, period.id, current);
    if (uri) setPhotos((held) => ({ ...held, [current]: uri }));
  });
  const send = () => share.run(async () => {
    const card = cards.current[current];
    if (!card) return;
    const file = await captureRef(card, { format: "png", quality: 1, width: profile.sharedWidth, height: profile.sharedHeight }).catch(() => {
      throw new Error("Couldn’t make the picture. Try again.");
    });
    await Sharing.shareAsync(file, { mimeType: "image/png", dialogTitle: `${period.title} Wrapped · ${PAGE_NAMES[current]}` });
  });
  const problem = photo.error ?? share.error;
  return (
    <>
      <View style={{ flex: 1 }} onLayout={(e) => setBox(e.nativeEvent.layout)}>
        <Pager items={pages} keyOf={(item) => item} onPage={setPage} dotsBottom={0} dotsName="Page" render={(item) => (
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center", paddingBottom: space.group }}>
            <View style={{ width: profile.wrappedWidth * scale, height: profile.wrappedHeight * scale }}>
              <View style={{ width: profile.wrappedWidth, height: profile.wrappedHeight, transform: [{ scale }], transformOrigin: "top left" }}>
                <WrappedPageCard cardRef={(card) => { cards.current[item] = card; }} page={item} season={season} period={period} name={name} soFar={soFar} photo={photos[item]} />
              </View>
            </View>
          </View>
        )} />
      </View>
      {problem ? <Txt kind="meta" colour="error" accessibilityLiveRegion="polite">{problem}</Txt> : null}
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.loose }}>
        <View style={{ flex: 1 }}><GlassButton title={photos[current] ? "Change photo" : "Add a photo"} busy={photo.busy} onPress={() => void pick()} leading={<Icon name="photo" size={icon.detail} />} /></View>
        {photos[current] ? <TextButton title="Remove photo" onPress={() => void photo.run(async () => {
          removePhoto(userId, period.id, current);
          setPhotos(({ [current]: _, ...rest }) => rest);
        })} /> : null}
      </View>
      <PrimaryButton title="Share this page" busy={share.busy} onPress={() => void send()} />
    </>
  );
}

function DatesSheet({ from, onChoose, onClose }: { from: Period | null; onChoose: (period: Period) => void; onClose: () => void }) {
  const [[start, end], setDates] = useState<[string, string]>(() => (from ? [from.startsOn, from.endsOn] : lastDays()));
  const now = new Date();
  const tooLong = daysIn(start, end) > LONGEST_DAYS;
  return (
    <Sheet title="Your dates" onClose={onClose}>
      <Group footer={tooLong ? null : "Up to a year. Both days count."}>
        <DateField label="From" value={start} startAt={now} max={now} onChange={(day) => setDates([day, day > end ? day : end])} />
        <DateField label="To" value={end} startAt={now} min={dayDate(start)} onChange={(day) => setDates([start, day])} />
      </Group>
      {tooLong ? <Txt kind="meta" colour="error">That’s more than a year. Choose dates closer together.</Txt> : null}
      <PrimaryButton title="Show my season" disabled={tooLong || !start || !end} onPress={() => onChoose(customPeriod(start, end))} />
      <TextButton title="Cancel" onPress={onClose} />
    </Sheet>
  );
}
