import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { at } from "../rules/testFixtures";
import { joe, marcus, nina, pat, person } from "./clubFixtures";
import {
  clubManagementReady, deleteClubDocument, deleteCommitteeRole, documentDetail, joinedText, loadCommittee, loadDocuments, newJoiners, personText,
  saveClubDocument, saveCommitteeRole,
} from "./committeeService";

type Result = { data: unknown; error: unknown };

function fake(tables: Record<string, Result>, rpcResult: Result = { data: "id-1", error: null }) {
  const selects: string[] = [];
  const query = (r: Result) => {
    const q = {
      select: (cols: string) => { selects.push(cols); return q; },
      eq: () => q,
      order: () => q,
      then: (ok: (v: Result) => unknown, no?: (e: unknown) => unknown) => Promise.resolve(r).then(ok, no),
    };
    return q;
  };
  const rpc = vi.fn(async () => rpcResult);
  const client = { from: (t: string) => query(tables[t] ?? { data: [], error: null }), rpc } as unknown as SupabaseClient;
  return { client, rpc, selects };
}

const missing = { data: null, error: { code: "42P01", message: "relation does not exist" } };

describe("committeeService", () => {
  it("hiddenUntilTheMigrationHasRun", async () => {
    const f = fake({ club_committee: missing, club_documents: missing });
    expect(await loadCommittee(f.client, "c-1")).toBeNull();
    expect(await loadDocuments(f.client, "c-1")).toBeNull();
    expect(await clubManagementReady(f.client, "c-1")).toBe(false);
    expect(await clubManagementReady({ tag: "client" } as unknown as SupabaseClient, "c-1")).toBe(false);
  });

  it("readsRolesAndDocumentsWithListedColumns", async () => {
    const f = fake({
      club_committee: { data: [{ id: "r1", title: "Safety officer", user_id: "u-max", shown_to_rowers: true, duty: "safety", position: 0 }], error: null },
      club_documents: { data: [{ id: "d1", title: "Constitution", kind: "link", url: "https://club.test/c.pdf", body: null, position: 0, updated_at: "2026-09-01T10:00:00Z" }], error: null },
    });
    expect(await loadCommittee(f.client, "c-1")).toEqual([{ id: "r1", title: "Safety officer", userId: "u-max", shownToRowers: true, duty: "safety", position: 0 }]);
    const docs = await loadDocuments(f.client, "c-1");
    expect(docs?.[0]).toMatchObject({ title: "Constitution", kind: "link", url: "https://club.test/c.pdf" });
    expect(documentDetail(docs![0])).toBe("PDF · Sep 2026");
    expect(f.selects.every((s) => s !== "*")).toBe(true);
    expect(await clubManagementReady(f.client, "c-1")).toBe(true);
  });

  it("writesThroughTheDatabaseFunctions", async () => {
    const f = fake({});
    expect(await saveCommitteeRole(f.client, null, { title: " Welfare officer ", userId: "u-kim", shownToRowers: true, duty: "welfare" })).toBe("id-1");
    expect(f.rpc).toHaveBeenLastCalledWith("save_committee_role", { p_role: null, p_title: "Welfare officer", p_user: "u-kim", p_shown: true, p_duty: "welfare", p_position: null });
    await deleteCommitteeRole(f.client, "r1");
    expect(f.rpc).toHaveBeenLastCalledWith("delete_committee_role", { p_role: "r1" });
    await saveClubDocument(f.client, "d1", { title: "How to pay the club", kind: "text", url: "https://ignored", body: " Pay at the boathouse. " });
    expect(f.rpc).toHaveBeenLastCalledWith("save_club_document", { p_doc: "d1", p_title: "How to pay the club", p_kind: "text", p_url: null, p_body: "Pay at the boathouse.", p_position: null });
    await deleteClubDocument(f.client, "d1");
    expect(f.rpc).toHaveBeenLastCalledWith("delete_club_document", { p_doc: "d1" });
  });

  it("theDatabasesWordsAreShown", async () => {
    const f = fake({}, { data: null, error: { code: "P0001", message: "Only your club’s admins can change the committee." } });
    await expect(deleteCommitteeRole(f.client, "r1")).rejects.toThrow("Only your club’s admins can change the committee.");
  });

  it("documentDetails", () => {
    const base = { id: "d", title: "T", position: 0, updatedAt: at(2026, 9, 3), body: null };
    expect(documentDetail({ ...base, kind: "link", url: "https://club.test/policy" })).toBe("Link · Sep 2026");
    expect(documentDetail({ ...base, kind: "text", url: null, body: "x" })).toBe("Text · Sep 2026");
  });

  it("personTextNamesWhoRunsTheClub", () => {
    const people = new Map([joe, marcus, nina].map((p) => [p.id, p]));
    expect(personText(marcus.id, people)).toBe("Marcus Reilly · admin");
    expect(personText(joe.id, people)).toBe("Joe Fenwick · owner");
    expect(personText(nina.id, people)).toBe("Nina Bergstrom");
    expect(personText(null, people)).toBe("Nobody yet");
    expect(personText("u-gone", people)).toBe("Not in the club now");
  });

  it("newJoinersAreRowersFromTheLast14DaysNewestFirst", () => {
    const now = at(2026, 12, 17, 12);
    const a = person("a", "Nia Owen", { clubJoinedAt: at(2026, 12, 15, 9).toISOString() });
    const b = person("b", "Pip Quinn", { clubJoinedAt: at(2026, 12, 14, 9).toISOString() });
    const old = person("c", "Old Hand", { clubJoinedAt: at(2026, 12, 2, 9).toISOString() });
    const coach = { ...pat, clubJoinedAt: at(2026, 12, 16, 9).toISOString() };
    expect(newJoiners([b, old, coach, a, nina], now).map((p) => p.id)).toEqual(["a", "b"]);
  });

  it("joinedTextOnTheLocalCalendar", () => {
    const now = at(2026, 12, 17, 12);
    expect(joinedText(at(2026, 12, 17, 8).toISOString(), now)).toBe("joined today");
    expect(joinedText(at(2026, 12, 16, 23).toISOString(), now)).toBe("joined yesterday");
    expect(joinedText(at(2026, 12, 15, 9).toISOString(), now)).toBe("joined Tue");
    expect(joinedText(at(2026, 12, 5, 9).toISOString(), now)).toBe("joined 5 Dec");
  });
});
