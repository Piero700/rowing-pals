// Who is coming to one session, by group (decision 125): each invited rower once, in the group they row in.
import type { ClubMember, PracticeResponse } from "../../rules/calendarTypes";
import { ROWER_GROUPS, rowerGroupOf, type RowerGroup } from "../../rules/rowerGroup";

export type ComingRow = { id: string; name: string; mark: "going" | "cant" | "none"; reason: string | null; cox: boolean };

const ORDER: Record<ComingRow["mark"], number> = { going: 0, none: 1, cant: 2 };

/** Every group's rows, each ordered going, no answer, can't, then by name. Members outside the audience are left out; an
 * invited rower with no answer is "none". Someone with no gender or category still shows (Not set), never dropped. */
export function whosComing(audience: Set<string>, responses: PracticeResponse[], members: ClubMember[]): Record<RowerGroup, ComingRow[]> {
  const out = Object.fromEntries(ROWER_GROUPS.map((g) => [g, [] as ComingRow[]])) as Record<RowerGroup, ComingRow[]>;
  const byUser = new Map(responses.map((r) => [r.userId, r]));
  for (const m of members) {
    if (!audience.has(m.id)) continue;
    const r = byUser.get(m.id);
    const mark: ComingRow["mark"] = r?.answer === "going" ? "going" : r?.answer === "cant" ? "cant" : "none";
    out[rowerGroupOf(m)].push({ id: m.id, name: m.displayName, mark, reason: r?.reason?.trim() ? r.reason : null, cox: m.side === "cox" });
  }
  // Invited people with no member record still count (the week list counts them), under Not set.
  const known = new Set(members.map((m) => m.id));
  for (const id of audience) {
    if (known.has(id)) continue;
    const r = byUser.get(id);
    const mark: ComingRow["mark"] = r?.answer === "going" ? "going" : r?.answer === "cant" ? "cant" : "none";
    out.notSet.push({ id, name: "Unknown rower", mark, reason: r?.reason?.trim() ? r.reason : null, cox: false });
  }
  for (const g of ROWER_GROUPS) out[g].sort((a, b) => ORDER[a.mark] - ORDER[b.mark] || a.name.localeCompare(b.name));
  return out;
}
