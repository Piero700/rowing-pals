import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import type { NotepadScore } from "../rules/notepadRules";
import {
  deleteScore, loadNotepad, loadNotepads, loadPostedSplits, loadScores, loadScoresFor, savePage, saveScore,
} from "./notepadService";

type Result = { data: unknown; error: unknown };
type Row = Record<string, unknown>;

/** Stands in for the client's query builder: filters return itself, a range resolves with its slice of the rows. */
class Query implements PromiseLike<Result> {
  readonly calls: Array<[string, unknown[]]> = [];
  constructor(private readonly result: Result) {}
  private note(name: string, args: unknown[]) { this.calls.push([name, args]); return this; }
  select(...a: unknown[]) { return this.note("select", a); }
  eq(...a: unknown[]) { return this.note("eq", a); }
  in(...a: unknown[]) { return this.note("in", a); }
  order(...a: unknown[]) { return this.note("order", a); }
  range(from: number, to: number): Promise<Result> {
    this.note("range", [from, to]);
    const { data, error } = this.result;
    return Promise.resolve(Array.isArray(data) ? { data: data.slice(from, to + 1), error } : this.result);
  }
  then<A, B>(ok?: ((v: Result) => A | PromiseLike<A>) | null, no?: ((e: unknown) => B | PromiseLike<B>) | null) {
    return Promise.resolve(this.result).then(ok, no);
  }
}

function fake(tables: Record<string, Row[]> = {}, rpcs: Record<string, Result> = {}) {
  const queries: Array<{ table: string; q: Query }> = [];
  const rpc = vi.fn((name: string, _params?: unknown) => new Query(rpcs[name] ?? { data: null, error: null }));
  const client = {
    from: (table: string) => {
      const q = new Query({ data: tables[table] ?? [], error: null });
      queries.push({ table, q });
      return q;
    },
    rpc,
  } as unknown as SupabaseClient;
  return { client, rpc, queries };
}

const score = (o: Partial<NotepadScore> = {}): NotepadScore => ({
  workoutId: "w1", userId: "r1", pieceIndex: 2, splitMs: 104_600, timeMs: 418_400, distanceM: null, rate: 28, satOut: false,
  source: "typed", splits500Ms: null, ...o,
});

describe("notepad writes", () => {
  it("savePageSendsBlocksInTheirStoredShape", async () => {
    const f = fake();
    await savePage(f.client, "w1", [
      { id: "t1", kind: "text", text: "Ratio!", title: "", cells: [] },
      { id: "t2", kind: "table", text: "", title: "Table", cells: [["Rower"], ["Ann"]] },
    ], "Rates high.", ["r2", "r1"]);
    expect(f.rpc).toHaveBeenCalledWith("save_notepad", {
      p_workout: "w1",
      p_blocks: [{ id: "t1", kind: "text", text: "Ratio!" }, { id: "t2", kind: "table", title: "Table", cells: [["Rower"], ["Ann"]] }],
      p_notes: "Rates high.", p_rower_order: ["r2", "r1"],
    });
  });

  it("saveScoreNamesEveryArgumentAndSendsSplitsOnlyWhenThereAreSome", async () => {
    const f = fake();
    await saveScore(f.client, score());
    expect(f.rpc).toHaveBeenCalledWith("save_notepad_score", {
      p_workout: "w1", p_user: "r1", p_piece: 2, p_split_ms: 104_600, p_time_ms: 418_400, p_distance_m: null, p_rate: 28,
      p_sat_out: false, p_source: "typed",
    });
    await saveScore(f.client, score({ splitMs: null, timeMs: null, rate: null, satOut: true }));
    expect(f.rpc.mock.calls[1][1]).toMatchObject({ p_split_ms: null, p_sat_out: true });
    await saveScore(f.client, score({ splits500Ms: [104_000, 105_000] }));
    expect(f.rpc.mock.calls[2][1]).toMatchObject({ p_splits_500_ms: [104_000, 105_000] });
  });

  it("deleteScoreTakesTheBoxOff", async () => {
    const f = fake();
    await deleteScore(f.client, "w1", "r1", 3);
    expect(f.rpc).toHaveBeenCalledWith("delete_notepad_score", { p_workout: "w1", p_user: "r1", p_piece: 3 });
  });

  it("aDatabaseErrorKeepsItsOwnWords", async () => {
    const f = fake({}, { save_notepad_score: { data: null, error: { message: "Type a split between 0:30.0 and 10:00.0, or mark them as sat out." } } });
    await expect(saveScore(f.client, score())).rejects.toThrow("Type a split between 0:30.0 and 10:00.0, or mark them as sat out.");
  });
});

describe("notepad reads", () => {
  it("noPageBeforeAnyCoachChangedIt", async () => {
    expect(await loadNotepad(fake().client, "w1")).toBeNull();
  });

  it("readsThePage", async () => {
    const f = fake({ coach_notepads: [{
      workout_id: "w1", club_id: "c1", notes: "Good", rower_order: ["r2"],
      blocks: [{ kind: "text", text: "Hi" }, { id: "x", kind: "table", title: "T", cells: [["A"]] }, { kind: "nope" }],
    }] });
    const page = await loadNotepad(f.client, "w1");
    expect(page?.notes).toBe("Good");
    expect(page?.rowerOrder).toEqual(["r2"]);
    expect(page?.blocks.map((b) => b.kind)).toEqual(["text", "table"]);
    expect(page?.blocks[0].id).toBeTruthy();
    expect(f.queries[0].q.calls).toContainEqual(["eq", ["workout_id", "w1"]]);
  });

  it("scannedOnIphoneShows: a scanned score reads with its source and 500m splits", async () => {
    const f = fake({ coach_notepad_scores: [
      { workout_id: "w1", user_id: "r1", piece_index: 0, split_ms: 104_600, time_ms: 418_400, distance_m: 2000, rate: 30, sat_out: false, source: "scanned", splits_500_ms: [103_000, 105_000, 105_400, 105_000], updated_by: "c1" },
      { workout_id: "w1", user_id: "r2", piece_index: 0, split_ms: null, time_ms: null, distance_m: null, rate: null, sat_out: true, source: "typed", splits_500_ms: null },
    ] });
    const scores = await loadScores(f.client, "w1");
    expect(scores[0]).toEqual({
      workoutId: "w1", userId: "r1", pieceIndex: 0, splitMs: 104_600, timeMs: 418_400, distanceM: 2000, rate: 30, satOut: false,
      source: "scanned", splits500Ms: [103_000, 105_000, 105_400, 105_000], updatedBy: "c1",
    });
    expect(scores[1]).toMatchObject({ satOut: true, splitMs: null, source: "typed", splits500Ms: null });
  });

  it("theNotebookReadsEveryWorkoutsPagesAndScores", async () => {
    const f = fake({
      coach_notepads: [{ workout_id: "w1", club_id: "c1", blocks: [], notes: "", rower_order: [] }],
      coach_notepad_scores: [{ workout_id: "w2", user_id: "r1", piece_index: 1, split_ms: 100_000, sat_out: false, source: "typed" }],
    });
    expect((await loadNotepads(f.client, ["w1", "w2"])).map((p) => p.workoutId)).toEqual(["w1"]);
    expect((await loadScoresFor(f.client, ["w1", "w2"]))[0]).toMatchObject({ workoutId: "w2", pieceIndex: 1, splitMs: 100_000 });
    expect(await loadNotepads(f.client, [])).toEqual([]);
  });

  it("postedSplitsComeFromTheMainPiece", async () => {
    const f = fake({ sessions: [
      { user_id: "r1", segments: [
        { label: "warmup", position: 0, splits_500_ms: [130_000] },
        { label: "main", position: 1, splits_500_ms: [104_000, 105_000] },
      ] },
      { user_id: "r2", segments: [{ label: "main", position: 0, splits_500_ms: null }] },
    ] });
    const splits = await loadPostedSplits(f.client, "w1");
    expect(splits.get("r1")).toEqual([104_000, 105_000]);
    expect(splits.has("r2")).toBe(false);
  });
});
