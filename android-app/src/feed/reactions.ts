export type ReactionRow = { kind: string; user_id: string };
export type ReactionCount = { kind: string; count: number; mine: boolean };

export const REACTIONS = [
  { key: "fire", emoji: "🔥", name: "Fire" }, { key: "muscle", emoji: "💪", name: "Strong" }, { key: "clap", emoji: "👏", name: "Clap" },
  { key: "party", emoji: "🎉", name: "Celebrate" }, { key: "boat", emoji: "🚣", name: "Rowing" }, { key: "heart", emoji: "❤️", name: "Love" },
  { key: "praise", emoji: "🙌", name: "Praise" }, { key: "bolt", emoji: "⚡", name: "Fast" }, { key: "wow", emoji: "😮", name: "Wow" },
  { key: "laugh", emoji: "😂", name: "Laugh" }, { key: "trophy", emoji: "🏆", name: "Trophy" }, { key: "blue_heart", emoji: "💙", name: "Blue heart" },
] as const;
/** On old posts only; not offered any more. */
const OLD = [{ key: "grimace", emoji: "😬", name: "Grimace" }, { key: "eyes", emoji: "👀", name: "Eyes" }] as const;
const KNOWN = [...REACTIONS, ...OLD];

export const reactionFor = (key: string): { emoji: string; name: string } => KNOWN.find((r) => r.key === key) ?? { emoji: "•", name: key };
const order = (key: string) => {
  const at = KNOWN.findIndex((r) => r.key === key);
  return at < 0 ? KNOWN.length : at;
};

export function countReactions(rows: readonly ReactionRow[], viewerId: string | null): ReactionCount[] {
  return [...new Set(rows.map((row) => row.kind))]
    .map((kind) => {
      const same = rows.filter((row) => row.kind === kind);
      return { kind, count: same.length, mine: same.some((row) => row.user_id === viewerId) };
    })
    .sort((a, b) => order(a.kind) - order(b.kind));
}

export function withReaction(rows: readonly ReactionRow[], kind: string, userId: string, on: boolean): ReactionRow[] {
  const others = rows.filter((row) => row.kind !== kind || row.user_id !== userId);
  return on ? [...others, { kind, user_id: userId }] : others;
}
