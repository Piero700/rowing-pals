import type { SupabaseClient } from "@supabase/supabase-js";
import { challengeKinds, type Challenge, type ChallengeKind, type ChallengeStanding } from "../rules/challengeRules";

// Club challenges (ChallengeService.swift; decision 91; docs/migrations/2026-10-18-challenges-and-erg-events.sql).

const columns = "id, club_id, kind, title, target_m, squad_ids, starts_on, ends_on";

interface Row {
  id: string;
  club_id: string;
  kind: string;
  title: string;
  target_m: number | null;
  squad_ids: string[] | null;
  starts_on: string;
  ends_on: string;
}

const toChallenge = (r: Row): Challenge => ({
  id: r.id,
  clubId: r.club_id,
  kind: challengeKinds.find((k) => k === r.kind) ?? "target",
  title: r.title,
  targetM: r.target_m ?? null,
  squadIds: r.squad_ids ?? [],
  startsOn: r.starts_on,
  endsOn: r.ends_on,
});

/** The club's challenges, the latest-ending first. */
export async function loadChallenges(client: SupabaseClient, clubId: string): Promise<Challenge[]> {
  const { data, error } = await client.from("challenges").select(columns).eq("club_id", clubId).order("ends_on", { ascending: false });
  if (error) throw error;
  return ((data ?? []) as Row[]).map(toChallenge);
}

export async function loadChallenge(client: SupabaseClient, id: string): Promise<Challenge> {
  const { data, error } = await client.from("challenges").select(columns).eq("id", id).single();
  if (error) throw error;
  return toChallenge(data as Row);
}

/** Every rower in the club with their metres between the challenge's days. */
export async function loadStandings(client: SupabaseClient, id: string): Promise<ChallengeStanding[]> {
  const { data, error } = await client.rpc("challenge_standings", { p_challenge: id });
  if (error) throw error;
  return ((data ?? []) as { user_id: string; display_name: string; metres: number | null; squad_ids: string[] | null }[]).map((r) => ({
    userId: r.user_id, displayName: r.display_name, metres: r.metres ?? 0, squadIds: r.squad_ids ?? [],
  }));
}

/** Whether the signed-in coach or admin can set challenges (`can_set_challenges`); an unreadable answer is no. */
export async function canSetChallenges(client: SupabaseClient, clubId: string): Promise<boolean> {
  const { data, error } = await client.rpc("can_set_challenges", { p_club: clubId });
  return !error && data === true;
}

export interface ChallengeFields {
  kind: ChallengeKind;
  title: string;
  targetM: number | null;
  squadIds: string[];
  startsOn: string;
  endsOn: string;
}

/** Saves a challenge, new (`id` null) or changed; returns its id. A squads challenge sends no metres, any other no squads. */
export async function saveChallenge(client: SupabaseClient, id: string | null, f: ChallengeFields): Promise<string> {
  const { data, error } = await client.rpc("save_challenge", {
    p_id: id,
    p_kind: f.kind,
    p_title: f.title.trim(),
    p_target_m: f.kind === "squads" ? null : f.targetM,
    p_squads: f.kind === "squads" ? f.squadIds : [],
    p_starts: f.startsOn,
    p_ends: f.endsOn,
  });
  if (error) throw error;
  return data as string;
}

export async function deleteChallenge(client: SupabaseClient, id: string): Promise<void> {
  const { error } = await client.rpc("delete_challenge", { p_id: id });
  if (error) throw error;
}
