import { looksLikeMonitor, emptyFields, isInterval as readsAsInterval, type MonitorFields } from "@/monitor/monitorParser";
import { newId } from "@/lib/ids";
import { isTyped, photographedPiece, photosOfPiece, postedReps, typedPiece, withScreens, type DraftPhoto, type Piece } from "./draft";
import { eventAccepts, looksLike, rankedResults, STANDARD_TESTS, testProblem, type ErgEvent, type RankedResult, type Test } from "./tests";
import { isWarmupOrCooldown, ownersOf, turnsIn } from "./turns";
import type { TodaysWorkout } from "./todaysWorkouts";

/* A port of the iPhone's ReviewSheetViewModel: everything about a session being posted, and the rules on it. */

export const MAX_LIBRARY = 10;
export const MAX_GALLERY = 6;
export const ZONES = [
  { key: "UT2", meaning: "Steady state" }, { key: "UT1", meaning: "Harder steady state" }, { key: "AT", meaning: "Threshold" }, { key: "TR", meaning: "Race pace" }, { key: "AN", meaning: "All-out" },
] as const;
export type Zone = (typeof ZONES)[number]["key"];
export const EFFORTS = ["Rest", "Very easy", "Easy", "Moderate", "Somewhat hard", "Hard", "Hard", "Very hard", "Very hard", "Extremely hard", "Maximal"];
export type Visibility = "following" | "club" | "everyone";
/** The stored word for Friends is `following`: people who follow each other. */
export const VISIBILITIES: readonly { value: Visibility; name: string }[] = [{ value: "following", name: "Friends" }, { value: "club", name: "My Club" }, { value: "everyone", name: "Everyone" }];

/** A photo with no monitor in it. Keeps what was read, so it can still be turned into a piece. */
export type GalleryPhoto = { id: string; photo: DraftPhoto; fields: MonitorFields | null };
export type Person = { id: string; name: string };

export type Review = {
  selfie: DraftPhoto | null;
  /** A posted session opened again: it stays one person's post, so turns aren't offered. */
  isEdit: boolean;
  /** Taken with Log's shutter, with or without a selfie. */
  isLive: boolean;
  pieces: Piece[];
  gallery: GalleryPhoto[];
  caption: string;
  zone: Zone;
  /** Null is Training. */
  test: Test | null;
  effort: number | null;
  visibility: Visibility;
  onLeaderboards: boolean;
  workout: TodaysWorkout | null;
  clubTests: Test[];
  events: ErgEvent[];
  countsForEvent: boolean;
  /** The test already answered "is this a test?" for. */
  askedAbout: string | null;
  tagged: string[];
  me: string | null;
  inTurns: boolean;
  /** Who rowed, in order; always holds the poster once turns are on. */
  rowers: string[];
  moved: Record<string, string>;
};

export function startReview(start: { selfie: string | null; isLive: boolean; typed: boolean; workout: TodaysWorkout | null }): Review {
  const zone = ZONES.find((z) => z.key === start.workout?.zone)?.key ?? "UT2";
  return {
    selfie: start.selfie ? { uri: start.selfie } : null, isEdit: false, isLive: start.isLive, pieces: start.typed ? [typedPiece("main")] : [], gallery: [], caption: "", zone, test: null, effort: null,
    visibility: "everyone", onLeaderboards: true, workout: start.workout, clubTests: [], events: [], countsForEvent: true, askedAbout: null, tagged: [], me: null, inTurns: false, rowers: [], moved: {},
  };
}

const total = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0);
const nextLabel = (pieces: readonly Piece[]) => (pieces.length === 0 ? "main" : "extra") as Piece["label"];
export const totalMetres = (r: Review) => total(r.pieces.map((p) => p.distanceM));
export const totalTime = (r: Review) => total(r.pieces.map((p) => p.timeMs));
export const averageSplit = (r: Review) => (totalMetres(r) > 0 ? Math.trunc(totalTime(r) / (totalMetres(r) / 500)) : null);
export const averageRate = (r: Review) => (totalMetres(r) > 0 ? Math.round((total(r.pieces.map((p) => p.rate * p.distanceM)) / totalMetres(r)) * 10) / 10 : null);
export const mainPiece = (r: Review) => r.pieces.find((p) => p.label === "main") ?? null;

/** Nothing backs the numbers: a typed session, or one with any typed piece. A monitor photo from the library counts like a live one. */
export const isManual = (r: Review) => !r.isLive && (r.pieces.length === 0 || r.pieces.some(isTyped));
export const isRanked = (r: Review) => !isManual(r) && r.onLeaderboards;
export const allTests = (r: Review) => [...STANDARD_TESTS, ...r.clubTests];
export const workoutLabel = (r: Review) => (r.test ? `${r.test.label} test` : r.zone);

export function eventFor(r: Review): ErgEvent | null {
  const main = mainPiece(r);
  if (isManual(r) || !main || main.isInterval) return null;
  return r.events.find((event) => eventAccepts(event, main.distanceM, main.timeMs)) ?? null;
}
/** A test this looks like, not yet answered. Never an interval workout: 10 × 500m is not a 5k. */
export function suggestedTest(r: Review): Test | null {
  const main = mainPiece(r);
  if (isManual(r) || r.test || !main || main.isInterval) return null;
  const test = looksLike(main.distanceM, main.timeMs);
  return test && test.key !== r.askedAbout ? test : null;
}
export function sessionTypeProblem(r: Review): string | null {
  if (!r.test) return null;
  const main = mainPiece(r);
  if (!main) return `Label one piece as Main to post a ${r.test.label} test.`;
  if (main.isInterval) return `Intervals can’t be a ${r.test.label} test: the rests break it up. Choose Training.`;
  return testProblem(r.test, main.distanceM, main.timeMs);
}

/** The first reason it can't be posted, shown above the button. */
export function blocker(r: Review): string | null {
  if (r.pieces.length === 0) return "Add a piece to post.";
  if (r.pieces.some((p) => p.distanceM <= 0 || p.timeMs <= 0)) return "Enter a distance and time for every piece.";
  if (r.pieces.some((p) => p.rate <= 0)) return "Enter the stroke rate for every piece.";
  if (isManual(r) && r.test) return "A typed-in session can’t be a test. Choose Training.";
  return turnsProblem(r) ?? sessionTypeProblem(r);
}

/** The piece that leads the post: Main for a test, else the fastest that isn't a warm-up or cool-down, the first on a tie. */
export function leadId(r: Review): string | null {
  const main = mainPiece(r);
  if (r.test && main) return main.id;
  const real = r.pieces.filter((p) => p.label !== "warmup" && p.label !== "cooldown" && p.splitMs > 0);
  const fastest = real.reduce<Piece | null>((best, p) => (!best || p.splitMs < best.splitMs ? p : best), null);
  return (fastest ?? main ?? r.pieces[0])?.id ?? null;
}
export const results = (r: Review): RankedResult[] =>
  rankedResults(r.pieces.filter((p) => !isTyped(p)).map((p) => ({ pieceId: p.id, label: p.label, distanceM: p.distanceM, timeMs: p.timeMs, isInterval: p.isInterval, reps: postedReps(p) })), allTests(r));

export const patchPiece = (r: Review, id: string, change: (piece: Piece) => Piece): Review => ({ ...r, pieces: r.pieces.map((p) => (p.id === id ? change(p) : p)) });
export const addTyped = (r: Review): Review => ({ ...r, pieces: [...r.pieces, typedPiece(nextLabel(r.pieces))] });
export const removePiece = (r: Review, id: string): Review => ({ ...r, pieces: r.pieces.filter((p) => p.id !== id) });
/** Choosing a test chooses AN too; the rower can still change it. */
export const chooseTest = (r: Review, test: Test | null): Review => ({ ...r, test, zone: test && !r.test ? "AN" : r.zone });
export function answerTest(r: Review, yes: boolean): Review {
  const test = suggestedTest(r);
  if (!test) return r;
  const asked = { ...r, askedAbout: test.key };
  return yes ? chooseTest(asked, test) : asked;
}
/** The club's own tests; on a coach's test day its test is chosen, unless the numbers were typed in. */
export function withClubTests(r: Review, clubTests: Test[]): Review {
  const next = { ...r, clubTests };
  const setTest = r.workout?.testKey ? allTests(next).find((test) => test.key === r.workout?.testKey) : null;
  return setTest && !r.test && !isManual(r) ? chooseTest(next, setTest) : next;
}

/**
 * Adds a photo that has been read. A monitor becomes a piece, or joins the piece it is another screen of (the same total).
 * Anything else goes with the post's other photos. `asPiece` makes it a piece whatever it looks like.
 */
export function addPhoto(r: Review, photo: DraftPhoto, fields: MonitorFields, takenAt: number | null, asPiece = false): Review {
  if (!asPiece && !looksLikeMonitor(fields)) return r.gallery.length >= MAX_GALLERY ? r : { ...r, gallery: [...r.gallery, { id: newId(), photo, fields }] };
  const rows = (readsAsInterval(fields) ? fields.repRows : fields.splitRows) ?? [];
  const [time, distance] = [fields.elapsedTimeMs.value, fields.distanceM.value];
  const same = rows.length > 0 && time !== null && distance !== null ? r.pieces.find((p) => !isTyped(p) && p.read.timeMs === time && p.read.distanceM === distance) : undefined;
  if (same) return patchPiece(r, same.id, (p) => withScreens(p, [{ photos: [photo], rows, takenAt }], { isInterval: readsAsInterval(fields), repDistanceM: fields.repDistanceM }));
  return { ...r, pieces: [...r.pieces, photographedPiece(nextLabel(r.pieces), photo, fields, takenAt)] };
}

const photographedAbove = (r: Review, id: string) => r.pieces.slice(0, r.pieces.findIndex((p) => p.id === id)).filter((p) => !isTyped(p)).at(-1) ?? null;
export const canJoinAbove = (r: Review, piece: Piece) => !isTyped(piece) && photographedAbove(r, piece.id) !== null;
/** "Same workout as the piece above": this piece's screens join it. */
export function joinAbove(r: Review, id: string): Review {
  const piece = r.pieces.find((p) => p.id === id);
  const above = piece && canJoinAbove(r, piece) ? photographedAbove(r, id) : null;
  if (!piece || !above) return r;
  return patchPiece(removePiece(r, id), above.id, (p) => withScreens(p, piece.screens, piece));
}

export const canMoveToGallery = (r: Review, piece: Piece) => !isTyped(piece) && r.pieces.length > 1 && r.gallery.length + photosOfPiece(piece).length <= MAX_GALLERY;
/** "Not a monitor photo": its numbers leave the total but stay with the photo, in case that was a mistake. */
export function moveToGallery(r: Review, id: string): Review {
  const piece = r.pieces.find((p) => p.id === id);
  if (!piece || !canMoveToGallery(r, piece)) return r;
  const kept = (value: number) => ({ value: value > 0 ? value : null, confidence: 1 });
  const fields: MonitorFields = { ...emptyFields(), distanceM: kept(piece.distanceM), elapsedTimeMs: kept(piece.timeMs), splitMs: kept(piece.splitMs), rate: kept(piece.rate) };
  return { ...removePiece(r, id), gallery: [...r.gallery, ...photosOfPiece(piece).map((photo, i) => ({ id: newId(), photo, fields: i === 0 ? fields : null }))] };
}
export const removeFromGallery = (r: Review, id: string): Review => ({ ...r, gallery: r.gallery.filter((g) => g.id !== id) });
export function readAsMonitor(r: Review, id: string): Review {
  const found = r.gallery.find((g) => g.id === id);
  return found ? addPhoto(removeFromGallery(r, id), found.photo, found.fields ?? emptyFields(), null, true) : r;
}

/** Turns are offered once two or more turns were read off photos. */
export const offersTurns = (r: Review) => !r.isEdit && turnsIn(r.pieces).filter((turn) => turn.photographed).length >= 2;
export const turnsOn = (r: Review) => r.inTurns && offersTurns(r);
export const turnOwners = (r: Review) => ownersOf(turnsIn(r.pieces), r.rowers, r.moved);
export function turnsProblem(r: Review): string | null {
  if (!turnsOn(r)) return null;
  if (r.pieces.some(isWarmupOrCooldown)) return "Rowed in turns can’t include a warm-up or cool-down. Remove it, or label it Main or Extra.";
  if (r.rowers.length < 2) return "Pick at least one person you rowed with.";
  const owners = turnOwners(r);
  if (r.me && !owners.includes(r.me)) return "Give yourself at least one piece.";
  return owners.some((owner) => owner !== r.me) ? null : "Give a piece to someone you rowed with.";
}
/** Who rowed and in what order; the poster is always in. */
export function setRowers(r: Review, ids: readonly string[]): Review {
  const rowers = [...new Set(ids)];
  return { ...r, rowers: r.me && !rowers.includes(r.me) ? [r.me, ...rowers] : rowers };
}
export const setInTurns = (r: Review, on: boolean): Review => (on ? setRowers({ ...r, inTurns: true }, r.rowers) : { ...r, inTurns: false });
export const moveTurn = (r: Review, key: string, rower: string): Review => ({ ...r, moved: { ...r.moved, [key]: rower } });
/** Rowing in turns, everyone who rowed is on the post and nobody else: the server tags them. */
export const peopleOn = (r: Review) => (turnsOn(r) ? r.rowers.filter((id) => id !== r.me) : r.tagged);
