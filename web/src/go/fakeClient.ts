import type { SupabaseClient } from "@supabase/supabase-js";

type Result = { data: unknown; error: unknown };

/** A stand-in for the database in tests: each table and function answers with what the test gives it, whatever the filters. */
export function fakeClient(tables: Record<string, Result>, rpcs: Record<string, Result> = {}, user = "u1") {
  const rpc = vi.fn((name: string) => Promise.resolve(rpcs[name] ?? { data: null, error: { code: "PGRST202", message: "missing" } }));
  const from = (table: string) => {
    const result = tables[table] ?? { data: null, error: { code: "42P01", message: "missing" } };
    const chain: Record<string, unknown> = {};
    for (const m of ["select", "eq", "in", "order", "gte", "lt", "gt", "not"]) chain[m] = () => chain;
    // A list answers a read of one row with its first.
    const one = Array.isArray(result.data) ? { ...result, data: result.data[0] ?? null } : result;
    chain.single = () => Promise.resolve(one);
    chain.maybeSingle = () => Promise.resolve(one);
    chain.then = (ok: (r: Result) => unknown, bad?: (e: unknown) => unknown) => Promise.resolve(result).then(ok, bad);
    return chain;
  };
  const client = {
    auth: { getSession: async () => ({ data: { session: { user: { id: user } } }, error: null }) },
    from,
    rpc,
    storage: { from: () => ({ upload: vi.fn().mockResolvedValue({ error: null }), remove: vi.fn() }) },
  };
  return { client: client as unknown as SupabaseClient, rpc };
}
