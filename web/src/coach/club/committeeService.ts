// The club's committee and documents (decision 137). Reads through RLS (members see roles shown to rowers; coaches and
// admins see every role); writes through save_committee_role, delete_committee_role, save_club_document and
// delete_club_document, admins only. Before docs/migrations/2026-12-20-club-management.sql has run the loads give null
// and the sections stay hidden.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ClubPerson } from "./clubService";

export type CommitteeDuty = "welfare" | "safety";

export interface CommitteeRole {
  id: string;
  title: string;
  userId: string | null;
  shownToRowers: boolean;
  duty: CommitteeDuty | null;
  position: number;
}

export interface CommitteeDraft {
  title: string;
  userId: string | null;
  shownToRowers: boolean;
  duty: CommitteeDuty | null;
}

export type DocumentKind = "link" | "text";

export interface ClubDocument {
  id: string;
  title: string;
  kind: DocumentKind;
  url: string | null;
  body: string | null;
  position: number;
  updatedAt: Date;
}

export interface DocumentDraft {
  title: string;
  kind: DocumentKind;
  url: string;
  body: string;
}

type Json = Record<string, unknown>;

const MISSING = new Set(["42P01", "PGRST205", "PGRST202", "42883"]);
const isMissing = (error: unknown) => MISSING.has(String((error as { code?: unknown } | null)?.code ?? ""));

function toError(error: unknown): Error {
  if (error instanceof Error) return error;
  const text = (error as { message?: unknown } | null)?.message;
  return new Error(typeof text === "string" && text ? text : "Something went wrong.");
}

async function rpc(client: SupabaseClient, fn: string, args: Json): Promise<unknown> {
  const { data, error } = await client.rpc(fn, args);
  if (error) throw isMissing(error) ? new Error("This needs the latest database update. Ask the club owner to run it.") : toError(error);
  return data;
}

export function decodeRole(r: Json): CommitteeRole {
  return {
    id: String(r.id),
    title: String(r.title ?? ""),
    userId: typeof r.user_id === "string" ? r.user_id : null,
    shownToRowers: r.shown_to_rowers === true,
    duty: r.duty === "welfare" || r.duty === "safety" ? r.duty : null,
    position: typeof r.position === "number" ? r.position : 0,
  };
}

export function decodeDocument(r: Json): ClubDocument {
  return {
    id: String(r.id),
    title: String(r.title ?? ""),
    kind: r.kind === "text" ? "text" : "link",
    url: typeof r.url === "string" ? r.url : null,
    body: typeof r.body === "string" ? r.body : null,
    position: typeof r.position === "number" ? r.position : 0,
    updatedAt: typeof r.updated_at === "string" ? new Date(r.updated_at) : new Date(0),
  };
}

/** Rows read through RLS; null when the table isn't there yet. Any other failure is thrown. */
async function rows(client: SupabaseClient, table: string, columns: string, clubId: string): Promise<Json[] | null> {
  let result: { data: unknown; error: unknown };
  try {
    result = await client.from(table).select(columns).eq("club_id", clubId).order("position").order("created_at");
  } catch {
    return null;
  }
  if (result.error) {
    if (isMissing(result.error)) return null;
    throw toError(result.error);
  }
  return (result.data ?? []) as Json[];
}

export async function loadCommittee(client: SupabaseClient, clubId: string): Promise<CommitteeRole[] | null> {
  const found = await rows(client, "club_committee", "id, title, user_id, shown_to_rowers, duty, position, created_at", clubId);
  return found && found.map(decodeRole);
}

export async function loadDocuments(client: SupabaseClient, clubId: string): Promise<ClubDocument[] | null> {
  const found = await rows(client, "club_documents", "id, title, kind, url, body, position, created_at, updated_at", clubId);
  return found && found.map(decodeDocument);
}

/** Whether the club-management migration has run: the Committee and Documents sections show only then. */
export async function clubManagementReady(client: SupabaseClient, clubId: string): Promise<boolean> {
  try {
    return (await loadCommittee(client, clubId)) !== null;
  } catch {
    // The table is there; reading it failed for another reason, which the section itself shows.
    return true;
  }
}

export async function saveCommitteeRole(client: SupabaseClient, id: string | null, d: CommitteeDraft, position: number | null = null): Promise<string> {
  return (await rpc(client, "save_committee_role", {
    p_role: id, p_title: d.title.trim(), p_user: d.userId, p_shown: d.shownToRowers, p_duty: d.duty, p_position: position,
  })) as string;
}

export async function deleteCommitteeRole(client: SupabaseClient, id: string): Promise<void> {
  await rpc(client, "delete_committee_role", { p_role: id });
}

export async function saveClubDocument(client: SupabaseClient, id: string | null, d: DocumentDraft, position: number | null = null): Promise<string> {
  return (await rpc(client, "save_club_document", {
    p_doc: id, p_title: d.title.trim(), p_kind: d.kind,
    p_url: d.kind === "link" ? d.url.trim() : null, p_body: d.kind === "text" ? d.body.trim() : null, p_position: position,
  })) as string;
}

export async function deleteClubDocument(client: SupabaseClient, id: string): Promise<void> {
  await rpc(client, "delete_club_document", { p_doc: id });
}

// MARK: - What the sections show

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "Link · Sep 2026", "PDF · Sep 2026" for a link to a PDF, "Text · Sep 2026". */
export function documentDetail(doc: ClubDocument): string {
  const what = doc.kind === "text" ? "Text" : /\.pdf($|[?#])/i.test(doc.url ?? "") ? "PDF" : "Link";
  return `${what} · ${MONTHS[doc.updatedAt.getMonth()]} ${doc.updatedAt.getFullYear()}`;
}

/** A role's person, with their club role when they run the club: "Jo Kay · admin". */
export function personText(userId: string | null, people: ReadonlyMap<string, ClubPerson>): string {
  if (!userId) return "Nobody yet";
  const p = people.get(userId);
  if (!p) return "Not in the club now";
  const role = p.role === "owner" ? "owner" : p.role === "co_owner" ? "co-owner" : p.role === "admin" ? "admin" : null;
  return role ? `${p.displayName} · ${role}` : p.displayName;
}

export const DUTY_LABELS: Record<CommitteeDuty, string> = { welfare: "Welfare officer", safety: "Safety officer" };

/** New joiners are members who joined in the last this many days. */
export const NEW_JOINER_DAYS = 14;

/** Rowers who joined in the last 14 days, newest first. */
export function newJoiners(members: readonly ClubPerson[], now: Date): ClubPerson[] {
  const from = now.getTime() - NEW_JOINER_DAYS * 24 * 60 * 60 * 1000;
  return members
    .filter((m) => m.isRower && m.clubJoinedAt !== null && new Date(m.clubJoinedAt).getTime() >= from && new Date(m.clubJoinedAt).getTime() <= now.getTime())
    .sort((a, b) => new Date(b.clubJoinedAt!).getTime() - new Date(a.clubJoinedAt!).getTime());
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** "joined today", "joined yesterday", "joined Tue" within the week, else "joined 3 Dec". On the rower's local calendar. */
export function joinedText(joinedAt: string, now: Date): string {
  const joined = new Date(joinedAt);
  const days = Math.round((startOfDay(now).getTime() - startOfDay(joined).getTime()) / (24 * 60 * 60 * 1000));
  if (days <= 0) return "joined today";
  if (days === 1) return "joined yesterday";
  if (days < 7) return `joined ${DAYS[joined.getDay()]}`;
  return `joined ${joined.getDate()} ${MONTHS[joined.getMonth()]}`;
}
