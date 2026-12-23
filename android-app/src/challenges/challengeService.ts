import { day, eventBoard, listGroups, status, type Challenge, type ChallengeKind, type ChallengeStanding, type ErgEvent, type ErgEventResult, type ListItem, type SquadLike } from "@web/coach/rules/challengeRules";
import { getSupabase, rowsOf } from "@/lib/supabase";
import { currentViewer, type Viewer } from "@/lib/viewer";

type ChallengeRow = { id: string; club_id: string; kind: ChallengeKind; title: string; target_m: number | null; squad_ids: string[] | null; starts_on: string; ends_on: string };
type EventRow = { id: string; club_id: string; title: string; distance_m: number | null; duration_ms: number | null; starts_at: string; ends_at: string };
type StandingRow = { user_id: string; display_name: string; metres: number | null; squad_ids: string[] | null };
type ResultRow = { user_id: string; display_name: string; gender: string | null; category: string | null; distance_m: number; time_ms: number };

const challengeOf = (row: ChallengeRow): Challenge => ({ id: row.id, clubId: row.club_id, kind: row.kind, title: row.title, targetM: row.target_m, squadIds: row.squad_ids ?? [], startsOn: row.starts_on, endsOn: row.ends_on });
const eventOf = (row: EventRow): ErgEvent => ({ id: row.id, clubId: row.club_id, title: row.title, distanceM: row.distance_m, durationMs: row.duration_ms, startsAt: new Date(row.starts_at), endsAt: new Date(row.ends_at) });

async function standings(id: string): Promise<ChallengeStanding[]> {
  const rows = rowsOf<StandingRow[]>(await getSupabase().rpc("challenge_standings", { p_challenge: id }));
  return rows.map((row) => ({ userId: row.user_id, displayName: row.display_name, metres: row.metres ?? 0, squadIds: row.squad_ids ?? [] }));
}
async function squads(clubId: string): Promise<SquadLike[]> {
  type Row = { id: string; name: string; squad_members: { user_id: string }[] };
  const rows = rowsOf<Row[]>(await getSupabase().from("squads").select("id, name, squad_members(user_id)").eq("club_id", clubId));
  return rows.map((row) => ({ id: row.id, name: row.name, memberIds: row.squad_members.map((member) => member.user_id) }));
}

export type ChallengeList = { viewer: Viewer; groups: ReturnType<typeof listGroups>; standings: ReadonlyMap<string, ChallengeStanding[]>; squads: SquadLike[] };
export type { ListItem };

/** Every challenge and erg event in the club, with how the ones on now are going. */
export async function loadChallenges(now = new Date()): Promise<ChallengeList> {
  const viewer = await currentViewer();
  if (!viewer.clubId) return { viewer, groups: listGroups([], [], now), standings: new Map(), squads: [] };
  const client = getSupabase();
  const [challenges, events] = await Promise.all([
    client.from("challenges").select().eq("club_id", viewer.clubId).order("ends_on", { ascending: false }).then((answer) => rowsOf<ChallengeRow[]>(answer).map(challengeOf)),
    client.from("erg_events").select().eq("club_id", viewer.clubId).order("starts_at", { ascending: false }).then((answer) => rowsOf<EventRow[]>(answer).map(eventOf)),
  ]);
  const running = challenges.filter((challenge) => status(challenge, day(now)) === "running");
  const [found, clubSquads] = await Promise.all([
    // One that can't be read just shows without its progress.
    Promise.all(running.map(async ({ id }) => [id, await standings(id).catch(() => null)] as const)),
    running.some((challenge) => challenge.kind === "squads") ? squads(viewer.clubId).catch(() => []) : [],
  ]);
  return { viewer, groups: listGroups(challenges, events, now), standings: new Map(found.flatMap(([id, rows]) => (rows ? [[id, rows] as const] : []))), squads: clubSquads };
}

export async function loadChallenge(id: string) {
  const viewer = await currentViewer();
  const row = rowsOf<ChallengeRow | null>(await getSupabase().from("challenges").select().eq("id", id).maybeSingle());
  if (!row) return null;
  const challenge = challengeOf(row);
  const [rows, clubSquads] = await Promise.all([standings(id), challenge.kind === "squads" ? squads(challenge.clubId) : []]);
  return { viewer, challenge, standings: rows, squads: clubSquads };
}

export async function loadErgEvent(id: string) {
  const viewer = await currentViewer();
  const row = rowsOf<EventRow | null>(await getSupabase().from("erg_events").select().eq("id", id).maybeSingle());
  if (!row) return null;
  const event = eventOf(row);
  const results = rowsOf<ResultRow[]>(await getSupabase().rpc("erg_event_board", { p_event: id }));
  const board: ErgEventResult[] = results.map((r) => ({ userId: r.user_id, displayName: r.display_name, gender: r.gender, category: r.category, distanceM: r.distance_m, timeMs: r.time_ms }));
  return { viewer, event, board: eventBoard(board, event) };
}
