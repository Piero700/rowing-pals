import type { SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getSupabase } from "../../lib/supabase";
import { loadClubMembers, loadMyClubRole, loadSquads, type ClubSquad } from "../club/clubService";
import { loadFollowUps, loadSquadCoaches, type FollowUpAssignment } from "../club/coachingTeamService";

export interface Named {
  id: string;
  name: string;
}

export interface CoachingTeam {
  /** The first read has answered (every part may still have fallen back to nothing). */
  ready: boolean;
  /** The signed-in coach's id; "" until known. */
  myId: string;
  /** Owners and co-owners assign follow-ups and choose squad coaches. */
  canManage: boolean;
  /** The club members who are coaches now, by name. */
  coaches: Named[];
  /** Every member's name, for naming someone who is no longer a coach. */
  people: Map<string, string>;
  squads: ClubSquad[];
  /** Squad id → current coaches only: a coach id that isn't a coach now is dropped. */
  squadCoaches: Map<string, string[]>;
  /** The same as stored, former coaches included: what a save must keep (the database holds those rows on purpose). */
  storedSquadCoaches: Map<string, string[]>;
  followUps: Map<string, FollowUpAssignment>;
  /** Squad ids by rower. */
  squadsOf: (rowerId: string) => string[];
  reload: () => void;
}

const byName = (a: Named, b: Named) => a.name.localeCompare(b.name, "en-GB", { sensitivity: "base" });

/** What the Coach and Squad filters and the assigned follow-ups need, read once per page. Each part falls back on its own:
 * with the squad-coaches migration not run the maps are empty and the pages still work; with no club id nothing is read. */
export function useCoachingTeam(clubId: string | null | undefined, client?: SupabaseClient): CoachingTeam {
  const [state, setState] = useState<Omit<CoachingTeam, "squadsOf" | "reload"> | null>(null);
  const [tries, setTries] = useState(0);
  const latest = useRef(0);

  useEffect(() => {
    if (!clubId) return;
    const mine = ++latest.current;
    void (async () => {
      let sb: SupabaseClient;
      try {
        sb = client ?? getSupabase();
      } catch {
        return;
      }
      const safe = <T,>(read: () => Promise<T>, fallback: T) => Promise.resolve().then(read).then((v) => v ?? fallback, () => fallback);
      const [me, members, squads, rawCoaches, followUps] = await Promise.all([
        safe(() => loadMyClubRole(sb), null),
        safe(() => loadClubMembers(sb, clubId), []),
        safe(() => loadSquads(sb, clubId), [] as ClubSquad[]),
        safe(() => loadSquadCoaches(sb, clubId), new Map<string, string[]>()),
        safe(() => loadFollowUps(sb, clubId), new Map<string, FollowUpAssignment>()),
      ]);
      if (mine !== latest.current) return;
      const coaches = members.filter((m) => m.isCoach).map((m) => ({ id: m.id, name: m.displayName })).sort(byName);
      const current = new Set(coaches.map((c) => c.id));
      const squadCoaches = new Map<string, string[]>();
      for (const [squadId, ids] of rawCoaches) {
        const kept = ids.filter((id) => current.has(id));
        if (kept.length > 0) squadCoaches.set(squadId, kept);
      }
      setState({
        ready: true, myId: me?.id ?? "", canManage: me?.role === "owner" || me?.role === "co_owner", coaches,
        people: new Map(members.map((m) => [m.id, m.displayName])), squads, squadCoaches, storedSquadCoaches: rawCoaches, followUps,
      });
    })();
    return () => {
      latest.current++;
    };
  }, [client, clubId, tries]);

  const reload = useCallback(() => setTries((n) => n + 1), []);
  return useMemo<CoachingTeam>(() => {
    const base = state ?? {
      ready: false, myId: "", canManage: false, coaches: [], people: new Map(), squads: [], squadCoaches: new Map(), storedSquadCoaches: new Map(), followUps: new Map(),
    };
    const memberOf = new Map<string, string[]>();
    for (const s of base.squads) for (const id of s.memberIds) memberOf.set(id, [...(memberOf.get(id) ?? []), s.id]);
    return { ...base, squadsOf: (rowerId) => memberOf.get(rowerId) ?? [], reload };
  }, [state, reload]);
}
