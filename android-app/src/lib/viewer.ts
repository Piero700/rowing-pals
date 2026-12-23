import type { ClubRole } from "@web/setup/setupService";
import { getSupabase, rowsOf } from "./supabase";

export type Gender = "men" | "women";
export type Viewer = {
  userId: string;
  displayName: string;
  username: string | null;
  gender: string | null;
  category: string;
  clubId: string | null;
  clubName: string | null;
  clubIsVerified: boolean;
  clubRole: ClubRole;
  isCoach: boolean;
  isRower: boolean;
  side: string | null;
  clubmateIds: string[];
  followingIds: string[];
  nonRowerIds: ReadonlySet<string>;
};

const MAX_AGE_MS = 120_000;
let held: { viewer: Promise<Viewer>; at: number } | null = null;

export function forgetViewer(): void {
  held = null;
}

/** Who is signed in, their club and who they follow; asked for once and shared by every screen for two minutes. */
export function currentViewer(): Promise<Viewer> {
  if (held && Date.now() - held.at < MAX_AGE_MS) return held.viewer;
  const viewer = fetchViewer();
  const mine = { viewer, at: Date.now() };
  held = mine;
  viewer.catch(() => {
    if (held === mine) held = null;
  });
  return viewer;
}

type ProfileRow = {
  display_name: string; username: string | null; gender: string | null; category: string; club_id: string | null;
  club_role: ClubRole | null; is_coach: boolean | null; is_rower: boolean | null; side?: string | null;
  clubs: { name: string; is_verified?: boolean | null } | null;
};
type MemberRow = { id: string; is_rower: boolean | null };

async function fetchViewer(): Promise<Viewer> {
  const client = getSupabase();
  const { data } = await client.auth.getSession();
  const userId = data.session?.user.id;
  if (!userId) throw new Error("Not signed in.");
  const [profileAnswer, followAnswer] = await Promise.all([
    client.from("profiles").select("*, clubs(*)").eq("id", userId).single(),
    client.from("follows").select("followee_id").eq("follower_id", userId).eq("status", "accepted"),
  ]);
  const profile = rowsOf<ProfileRow>(profileAnswer);
  const followingIds = rowsOf<{ followee_id: string }[]>(followAnswer).map((row) => row.followee_id);
  const [members, followedCoaches] = await Promise.all([
    profile.club_id
      ? client.from("profiles").select("id, is_rower").eq("club_id", profile.club_id).then((a) => rowsOf<MemberRow[]>(a))
      : [],
    followingIds.length
      ? client.from("profiles").select("id, is_rower").in("id", followingIds).eq("is_rower", false).then((a) => rowsOf<MemberRow[]>(a))
      : [],
  ]);
  return {
    userId,
    displayName: profile.display_name,
    username: profile.username,
    gender: profile.gender,
    category: profile.category,
    clubId: profile.club_id,
    clubName: profile.clubs?.name ?? null,
    clubIsVerified: profile.clubs?.is_verified === true,
    clubRole: profile.club_role ?? "member",
    isCoach: profile.is_coach === true,
    isRower: profile.is_rower !== false,
    side: profile.side ?? null,
    clubmateIds: members.map((m) => m.id),
    followingIds,
    nonRowerIds: new Set([...members, ...followedCoaches].filter((m) => m.is_rower === false).map((m) => m.id)),
  };
}
