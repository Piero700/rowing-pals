import type { RepColumns } from "./reps";
import type { ReactionRow } from "./reactions";

export type PostClub = { name: string; is_verified?: boolean | null };
export type PieceLabel = "warmup" | "main" | "cooldown" | "extra";
export type Piece = RepColumns & {
  id: string; label: PieceLabel; position: number; split_ms: number | null; rate?: number | null; monitor_photo_path: string | null;
  screen_photo_paths: string[] | null; is_lead?: boolean; was_edited: boolean | null;
};
export type Post = {
  id: string; user_id: string; caption: string | null; workout_label: string | null; total_distance_m: number; total_time_ms: number; avg_split_ms: number | null;
  avg_rate: number | null; photo_verified: boolean; logged_late: boolean; is_new_pb: boolean; posted_at: string;
  profiles: { display_name: string; category: string; gender: string | null; clubs: PostClub | null };
  segments: Piece[]; session_photos: { position: number; path: string }[]; reactions: ReactionRow[]; comments: { count: number }[];
};
export type Tag = { session_id: string; user_id: string; profiles: { display_name: string } };

export const PIECE_NAMES: Record<PieceLabel, string> = { warmup: "Warm-up", main: "Main", cooldown: "Cool-down", extra: "Extra" };
const inOrder = (pieces: readonly Piece[]) => [...pieces].sort((a, b) => a.position - b.position);

/** The piece the card's numbers come from: the chosen one, else the main piece, else the first. */
export function leadOf(post: Pick<Post, "segments">): Piece | null {
  return post.segments.find((piece) => piece.is_lead) ?? post.segments.find((piece) => piece.label === "main") ?? inOrder(post.segments)[0] ?? null;
}

export function leadNumbers(post: Post): { distanceM: number; timeMs: number; splitMs: number | null } {
  const lead = leadOf(post);
  const split = lead?.split_ms ?? post.avg_split_ms;
  return { distanceM: lead?.distance_m ?? post.total_distance_m, timeMs: lead?.time_ms ?? post.total_time_ms, splitMs: split && split > 0 ? split : null };
}

/** Every photo once: the lead piece's screens, the other pieces', then the session's own photos. */
export function photosOf(post: Pick<Post, "segments" | "session_photos">): string[] {
  const lead = leadOf(post);
  const pieces = [...(lead ? [lead] : []), ...inOrder(post.segments).filter((piece) => piece.id !== lead?.id)];
  const screens = pieces.flatMap((piece) => [...(piece.monitor_photo_path ? [piece.monitor_photo_path] : []), ...(piece.screen_photo_paths ?? [])]);
  const extras = [...post.session_photos].sort((a, b) => a.position - b.position).map((photo) => photo.path);
  return [...new Set([...screens, ...extras])];
}

/** A photo's numbers were changed by hand. */
export const isEdited = (post: Pick<Post, "photo_verified" | "segments">) => post.photo_verified && post.segments.some((piece) => piece.was_edited === true);
