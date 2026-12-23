import { normalised } from "@web/rules/username";
import { fetchAllPages } from "@web/lib/fetchAllPages";
import { getSupabase, rowsOf } from "@/lib/supabase";
import { currentViewer } from "@/lib/viewer";
import type { FollowState } from "./follows";

export type Person = { id: string; display_name: string; username: string | null; category: string; is_private: boolean; clubs: { name: string; is_verified?: boolean | null } | null };
export type PeopleList = "followers" | "following" | "find";
export type People = { people: Person[]; me: string; states: ReadonlyMap<string, FollowState>; followsMe: ReadonlySet<string> };

const COLUMNS = "*, clubs(*)";
const MOST = 40;
/** Ids sent in one request; more would make the address too long. */
const CHUNK = 100;
type Follow = { follower_id: string; followee_id: string; status: string };

async function inOrder(ids: readonly string[]): Promise<Person[]> {
  const found: Person[] = [];
  for (let at = 0; at < ids.length; at += CHUNK) found.push(...rowsOf<Person[]>(await getSupabase().from("profiles").select(COLUMNS).in("id", ids.slice(at, at + CHUNK))));
  const byId = new Map(found.map((person) => [person.id, person]));
  return ids.flatMap((id) => byId.get(id) ?? []);
}

/** The people on one side of someone's follows, newest first. */
async function followed(of: string, list: "followers" | "following", status = "accepted"): Promise<string[]> {
  const [mine, theirs] = list === "followers" ? (["followee_id", "follower_id"] as const) : (["follower_id", "followee_id"] as const);
  const rows = await fetchAllPages<Follow>((from, to) => getSupabase().from("follows").select("follower_id, followee_id, status").eq(mine, of).eq("status", status).order("created_at", { ascending: false }).order(theirs).range(from, to));
  return rows.map((row) => row[theirs]);
}

/** By name or @username; never yourself, or anyone on either side of a block. */
export async function searchPeople(text: string): Promise<Person[]> {
  const client = getSupabase();
  const { userId } = await currentViewer();
  // These characters mean something in the search's own language, and no name needs them.
  const safe = text.trim().replace(/[,()*%"\\]/g, "");
  let query = client.from("profiles").select(COLUMNS).neq("id", userId);
  if (safe) query = query.or(`display_name.ilike.%${safe}%,username.ilike.%${normalised(safe)}%`);
  const [people, blocks] = await Promise.all([
    query.order("display_name").limit(MOST).then((answer) => rowsOf<Person[]>(answer)),
    client.from("blocks").select("blocker_id, blocked_id").then((answer) => rowsOf<{ blocker_id: string; blocked_id: string }[]>(answer)),
  ]);
  const hidden = new Set(blocks.flatMap((row) => [row.blocker_id, row.blocked_id]));
  return people.filter((person) => !hidden.has(person.id));
}

export async function loadPeople(list: PeopleList, of: string | null, text: string): Promise<People> {
  const { userId } = await currentViewer();
  const [people, mine, followsMe] = await Promise.all([
    list === "find" ? searchPeople(text) : followed(of ?? userId, list).then(inOrder),
    fetchAllPages<Follow>((from, to) => getSupabase().from("follows").select("follower_id, followee_id, status").eq("follower_id", userId).order("followee_id").range(from, to)),
    followed(userId, "followers"),
  ]);
  return { people, me: userId, states: new Map(mine.map((row) => [row.followee_id, row.status === "accepted" ? "following" : "requested"])), followsMe: new Set(followsMe) };
}

export async function loadRequests(): Promise<Person[]> {
  const { userId } = await currentViewer();
  return inOrder(await followed(userId, "followers", "pending"));
}
export async function answerRequest(follower: string, accept: boolean): Promise<void> {
  const { userId } = await currentViewer();
  const table = getSupabase().from("follows");
  const { error } = await (accept ? table.update({ status: "accepted" }) : table.delete()).eq("follower_id", follower).eq("followee_id", userId);
  if (error) throw error;
}
