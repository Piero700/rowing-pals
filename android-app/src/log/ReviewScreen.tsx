import { useCallback, useEffect, useState, type ReactNode } from "react";
import { ActivityIndicator, BackHandler, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { messageFor } from "@web/auth/authService";
import { GlassButton, PrimaryButton } from "@/design/Buttons";
import { Group, GroupButton, GroupLink, GroupNote, GroupToggle } from "@/design/Grouped";
import { Hint } from "@/design/Hint";
import { Page } from "@/design/Page";
import { Photo } from "@/design/Photo";
import { PhotoViewer } from "@/design/PhotoViewer";
import { Press } from "@/design/Press";
import { Segmented } from "@/design/Segmented";
import { Select } from "@/design/Select";
import { Sheet } from "@/design/Sheet";
import { useColours } from "@/design/theme";
import { icon, radius, size, space, type } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { Icon } from "@/design/Icon";
import { duration, grouped, metres, pace } from "@/lib/format";
import { usePaceDisplay } from "@/lib/paceDisplay";
import { TagPicker } from "@/post/TagPicker";
import { AskCard } from "./AskCard";
import { MonitorCamera } from "./MonitorCamera";
import { chooseFromLibrary } from "./photoFiles";
import { PieceCard } from "./PieceCard";
import {
  addTyped, allTests, answerTest, blocker, canJoinAbove, canMoveToGallery, chooseTest, EFFORTS, eventFor, isManual, joinAbove, leadId, moveToGallery, offersTurns, patchPiece, peopleOn, readAsMonitor,
  removeFromGallery, removePiece, sessionTypeProblem, suggestedTest, totalMetres, turnsOn, VISIBILITIES, workoutLabel, ZONES, type GalleryPhoto, type Review,
} from "./review";
import { isTyped, PIECE_LABELS } from "./draft";
import { eventPiece } from "./tests";
import { TurnsSection } from "./TurnsSection";
import { useReview, type ReviewStart } from "./useReview";

const EFFORT_OPTIONS = [{ value: null as number | null, name: "Not rated" }, ...EFFORTS.map((word, value) => ({ value: value as number | null, name: `${value} · ${word}` }))];
type Edit = (change: (review: Review) => Review) => void;

export function ReviewScreen({ start, onBack, onPosted }: { start: ReviewStart; onBack: () => void; onPosted: () => void }) {
  const colours = useColours();
  const isEdit = start.editing !== undefined;
  const { review, change, isChanged, read, reading, note, people, posting, error, canPost, post } = useReview(start);
  const [sheet, setSheet] = useState<"add" | "leave" | null>(null);
  const [camera, setCamera] = useState(false);
  const [libraryError, setLibraryError] = useState<string | null>(null);
  const nothingToLose = isEdit ? !isChanged : review.gallery.length === 0 && review.caption === "" && review.pieces.every((piece) => isTyped(piece) && !piece.wasEdited);
  const leave = useCallback(() => (posting !== null ? undefined : nothingToLose ? onBack() : setSheet("leave")), [nothingToLose, onBack, posting]);
  useEffect(() => {
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      if (camera) setCamera(false);
      else leave();
      return true;
    });
    return () => back.remove();
  }, [camera, leave]);

  const fromLibrary = async () => {
    setSheet(null);
    setLibraryError(null);
    try {
      const { photos, lost } = await chooseFromLibrary();
      if (lost > 0) setLibraryError("Some of those photos couldn’t be opened. Try them again, or take a new one.");
      read(photos);
    } catch (e) {
      setLibraryError(messageFor(e));
    }
  };
  if (camera) {
    return (
      <MonitorCamera onBack={() => setCamera(false)}
        onPhoto={(uri) => {
          setCamera(false);
          read([{ uri, takenAt: Date.now() }]);
        }} />
    );
  }
  const finish = async () => (await post()) && onPosted();
  const addAny = () => setSheet("add");
  const lead = review.pieces.length > 1 ? leadId(review) : null;
  return (
    <>
      <Page title={isEdit ? "Edit post" : "Review session"} onBack={leave} footer={<PostBar title={isEdit ? "Save post" : "Post session"} review={review} reading={reading} posting={posting} error={error} canPost={canPost} onPost={() => void finish()} />}>
        <View style={{ gap: space.chip, padding: space.card, borderRadius: radius.card, borderWidth: size.hairline, borderColor: colours.cardEdge, backgroundColor: colours.card }}>
          <Txt kind="section" colour="inkSecondary">Workout total</Txt>
          <Txt kind="title">{totalMetres(review) > 0 ? <>{grouped(totalMetres(review))}<Txt colour="inkSecondary"> m</Txt></> : "–"}</Txt>
        </View>
        <Section title={review.pieces.every(isTyped) && !reading ? "Enter the numbers" : "Check the numbers"}>
          {review.pieces.map((piece) => (
            <PieceCard key={piece.id} piece={piece} isLead={piece.id === lead} onChange={(edit) => change((r) => patchPiece(r, piece.id, edit))} onAddPhoto={addAny}
              onRemove={review.pieces.length > 1 ? () => change((r) => removePiece(r, piece.id)) : null}
              onNotMonitor={canMoveToGallery(review, piece) ? () => change((r) => moveToGallery(r, piece.id)) : null}
              onJoinAbove={canJoinAbove(review, piece) ? () => change((r) => joinAbove(r, piece.id)) : null} />
          ))}
          {reading ? (
            <View accessibilityLiveRegion="polite" style={{ flexDirection: "row", justifyContent: "center", alignItems: "center", gap: space.gap, minHeight: size.tap }}>
              <ActivityIndicator color={colours.ink} /><Txt kind="meta" colour="inkSecondary">Reading photo…</Txt>
            </View>
          ) : null}
          {review.isLive ? null : <GlassButton title="Add another piece" leading={<Icon name="plus" size={icon.small} />} onPress={() => change(addTyped)} />}
        </Section>
        <Splits review={review} change={change} />
        <Section title="Caption">
          <TextInput accessibilityLabel="Caption" placeholder="How did it feel?" placeholderTextColor={colours.inkFaint} selectionColor={colours.brand} maxFontSizeMultiplier={1.4} multiline maxLength={2000} value={review.caption} onChangeText={(caption) => change((r) => ({ ...r, caption }))}
            style={[type.body, { minHeight: size.caption, padding: space.card, textAlignVertical: "top", borderRadius: radius.input, borderWidth: size.hairline, borderColor: colours.line, backgroundColor: colours.card, color: colours.ink }]} />
        </Section>
        <TrainedWithRow review={review} people={people} change={change} />
        {offersTurns(review) ? <TurnsSection review={review} people={people} onChange={change} /> : null}
        <Section title="Photos">
          {review.gallery.length > 0 ? <Gallery photos={review.gallery} change={change} /> : null}
          {note ?? libraryError ? <GroupNote error={libraryError !== null}>{(libraryError ?? note)!}</GroupNote> : null}
          <GlassButton title="Add another photo" disabled={reading} onPress={addAny} />
        </Section>
        <SessionType review={review} change={change} />
        <Counting review={review} change={change} />
        <Section title="Who can see this">
          <Segmented label="Who can see this" options={VISIBILITIES.map((v) => v.name)} selected={VISIBILITIES.findIndex((v) => v.value === review.visibility)} onSelect={(i) => change((r) => ({ ...r, visibility: VISIBILITIES[i].value }))} />
          <Hint>Friends: people you follow who follow you back.</Hint>
        </Section>
      </Page>
      {sheet === "add" ? (
        <Sheet title="Add photo" onClose={() => setSheet(null)}>
          <Group>
            <GroupButton title="Take photo" onPress={() => { setSheet(null); setCamera(true); }} />
            <GroupButton title="Choose from library" onPress={() => void fromLibrary()} />
          </Group>
          <Hint kind="meta">A photo of the erg monitor is read and added as a piece. Any other photo is added to the post’s photos.</Hint>
        </Sheet>
      ) : null}
      {sheet === "leave" && isEdit ? (
        <Sheet title="Save your changes?" onClose={() => setSheet(null)}>
          <Txt kind="meta" colour="inkSecondary">You’ve changed this post since it was posted.</Txt>
          <Group>
            <GroupButton title="Save post" disabled={!canPost} onPress={() => { setSheet(null); void finish(); }} />
            <GroupButton title="Keep editing" onPress={() => setSheet(null)} />
            <GroupButton title="Discard changes" destructive onPress={onBack} />
          </Group>
        </Sheet>
      ) : null}
      {sheet === "leave" && !isEdit ? (
        <Sheet title="Leave without posting?" onClose={() => setSheet(null)}>
          <Txt kind="meta" colour="inkSecondary">The photos and numbers on this screen will be lost.</Txt>
          <Group>
            <GroupButton title="Keep editing" onPress={() => setSheet(null)} />
            <GroupButton title="Discard session" destructive onPress={onBack} />
          </Group>
        </Sheet>
      ) : null}
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: space.gap }}>
      <Txt kind="heading" accessibilityRole="header">{title}</Txt>
      {children}
    </View>
  );
}

type PostBarProps = { title: string; review: Review; reading: boolean; posting: string | null; error: string | null; canPost: boolean; onPost: () => void };
function PostBar({ title, review, reading, posting, error, canPost, onPost }: PostBarProps) {
  const colours = useColours();
  const insets = useSafeAreaInsets();
  const reason = posting ?? (reading ? "Reading your photo…" : blocker(review));
  return (
    <View style={{ width: "100%", maxWidth: size.formMax, alignSelf: "center", gap: space.chip, paddingHorizontal: space.screen, paddingTop: space.gap, paddingBottom: space.tight + insets.bottom, backgroundColor: colours.ground }}>
      {error && !posting ? <Txt kind="meta" colour="error" accessibilityLiveRegion="polite">{error}</Txt> : reason ? <Txt kind="meta" colour="inkSecondary">{reason}</Txt> : null}
      <PrimaryButton title={title} busy={posting !== null} disabled={!canPost} onPress={onPost} />
    </View>
  );
}

function Splits({ review, change }: { review: Review; change: Edit }) {
  const { display } = usePaceDisplay();
  return (
    <Section title="Splits">
      <Select label="Zone" options={ZONES.map((zone) => ({ value: zone.key, name: `${zone.key} · ${zone.meaning}` }))} value={review.zone} onChange={(zone) => change((r) => ({ ...r, zone }))} />
      {review.test ? <Hint kind="meta">A test is an all-out effort, so AN is chosen. Change it if this wasn’t flat out.</Hint> : null}
      <Select label="How hard did it feel? (optional)" options={EFFORT_OPTIONS} value={review.effort} onChange={(effort) => change((r) => ({ ...r, effort }))} />
      {review.pieces.length > 0 ? (
        <Group>
          {review.pieces.map((piece) => (
            <View key={piece.id} accessible style={{ flexDirection: "row", alignItems: "center", gap: space.tight, minHeight: size.row, paddingHorizontal: space.card }}>
              <Txt colour={piece.label === "main" ? "brand" : "inkSecondary"} numberOfLines={1}>{piece.label === "main" ? workoutLabel(review) : PIECE_LABELS.find((l) => l.value === piece.label)?.name}</Txt>
              <Txt kind="label" colour="inkSecondary" numberOfLines={1} style={{ flex: 1 }}>{piece.distanceM > 0 || piece.timeMs > 0 ? `${metres(piece.distanceM)} · ${duration(piece.timeMs)}` : ""}</Txt>
              <Txt>{piece.splitMs > 0 ? pace(piece.splitMs, display) : "–"}</Txt>
            </View>
          ))}
        </Group>
      ) : null}
    </Section>
  );
}

function TrainedWithRow({ review, people, change }: { review: Review; people: readonly { id: string; name: string }[]; change: Edit }) {
  const [open, setOpen] = useState(false);
  const names = peopleOn(review).flatMap((id) => people.find((person) => person.id === id)?.name ?? []).join(", ");
  const inTurns = turnsOn(review);
  return (
    <Section title="Trained with">
      <Group footer={inTurns ? "Everyone who rowed is on the post. Change them under Rowed in turns." : null}>
        {inTurns ? <View style={{ justifyContent: "center", minHeight: size.row, paddingHorizontal: space.card }}><Txt colour="inkSecondary">{names || "Nobody yet"}</Txt></View>
          : <GroupLink label={names ? "With" : "Tag the people you trained with"} value={names || null} placeholder="Add" leading="people" onPress={() => setOpen(true)} />}
      </Group>
      {open ? <TagPicker selected={review.tagged} busy={false} error={null} onClose={() => setOpen(false)} onSave={(tagged) => { change((r) => ({ ...r, tagged })); setOpen(false); }} /> : null}
    </Section>
  );
}

function Gallery({ photos, change }: { photos: readonly GalleryPhoto[]; change: Edit }) {
  const colours = useColours();
  const [open, setOpen] = useState<number | null>(null);
  const [holding, setHolding] = useState<string | null>(null);
  return (
    <View style={{ gap: space.tight }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.tight }}>
        {photos.map(({ id, photo }, index) => (
          <View key={id}>
            <Press accessibilityLabel={`Photo ${index + 1} of ${photos.length}. Open full screen`} accessibilityHint="Press and hold if it’s a monitor photo" onPress={() => setOpen(index)} onLongPress={() => setHolding(id)}>
              <Photo url={photo.uri} style={{ width: size.galleryThumb, height: size.galleryThumb, borderRadius: radius.input }} />
            </Press>
            <Press accessibilityLabel={`Remove photo ${index + 1}`} onPress={() => change((r) => removeFromGallery(r, id))} outer={{ position: "absolute", top: 0, right: 0 }} style={{ width: size.tap, height: size.tap, alignItems: "flex-end", padding: space.caption }}>
              <View style={{ width: size.removeDot, height: size.removeDot, borderRadius: radius.full, alignItems: "center", justifyContent: "center", backgroundColor: colours.scrim }}><Icon name="close" size={icon.chip} colour="onPhoto" /></View>
            </Press>
          </View>
        ))}
      </ScrollView>
      <Hint>Press and hold a photo if it’s actually a monitor photo.</Hint>
      {open !== null ? <PhotoViewer urls={photos.map((item) => item.photo.uri)} start={open} onClose={() => setOpen(null)} /> : null}
      {holding ? (
        <Sheet title="This photo" onClose={() => setHolding(null)}>
          <Group>
            <GroupButton title="Read as monitor photo" onPress={() => { change((r) => readAsMonitor(r, holding)); setHolding(null); }} />
            <GroupButton title="Remove photo" destructive onPress={() => { change((r) => removeFromGallery(r, holding)); setHolding(null); }} />
          </Group>
        </Sheet>
      ) : null}
    </View>
  );
}

function SessionType({ review, change }: { review: Review; change: Edit }) {
  const suggested = suggestedTest(review);
  const problem = sessionTypeProblem(review);
  // A typed-in session can only be Training: there's no photo to prove a test.
  if (isManual(review) && !review.test) return null;
  const tests = isManual(review) ? [] : allTests(review);
  const options = [{ value: null as string | null, name: "Training" }, ...tests.map((test) => ({ value: test.key as string | null, name: `${test.label} test` }))];
  return (
    <View style={{ gap: space.gap }}>
      {suggested ? <AskCard title={`This looks like a ${suggested.label} test.`} detail={`Call it a ${suggested.label} test? It goes on the ${suggested.label} leaderboard either way.`} yes="Yes" no="No" onYes={() => change((r) => answerTest(r, true))} onNo={() => change((r) => answerTest(r, false))} /> : null}
      <Select label="Session type" options={options} value={review.test?.key ?? null} onChange={(key) => change((r) => chooseTest(r, allTests(r).find((test) => test.key === key) ?? null))} />
      {problem ? <Txt kind="meta" colour="inkSecondary">{problem}</Txt> : null}
    </View>
  );
}

/** What the session counts for: leaderboards, and an erg event if one is on. */
function Counting({ review, change }: { review: Review; change: Edit }) {
  const manual = isManual(review);
  const event = eventFor(review);
  const isOn = review.events[0];
  return (
    <View style={{ gap: space.gap }}>
      {manual ? <Hint kind="meta">Typed-in sessions count toward your own totals and streak, but never appear on leaderboards or set test results, because the numbers can’t be checked against a monitor photo. A monitor photo, live or from your library, can.</Hint> : (
        <Group><GroupToggle label="Include on leaderboards" detail="Your volume, and any piece or rep at a test distance or time." value={review.onLeaderboards} onChange={(onLeaderboards) => change((r) => ({ ...r, onLeaderboards }))} /></Group>
      )}
      {event ? <Group><GroupToggle label={`Count for ${event.title}`} detail={`Your ${eventPiece(event)} goes on the event’s board.`} value={review.countsForEvent} onChange={(countsForEvent) => change((r) => ({ ...r, countsForEvent }))} /></Group>
        : isOn ? <Txt kind="meta" colour="inkSecondary">{manual ? `${isOn.title} is on, but typed-in sessions can’t count for it: the numbers can’t be checked against a monitor photo.` : `${isOn.title} is on: make a ${eventPiece(isOn)} your main piece to count it for the event.`}</Txt> : null}
    </View>
  );
}
