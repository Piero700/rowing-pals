import { fetchAllPages } from "./fetchAllPages";

test("fetchAllPagesReadsEveryPage", async () => {
  const all = Array.from({ length: 2500 }, (_, i) => i);
  const calls: Array<[number, number]> = [];
  const rows = await fetchAllPages<number>(async (from, to) => {
    calls.push([from, to]);
    return { data: all.slice(from, to + 1), error: null };
  });
  expect(rows).toHaveLength(2500);
  expect(calls).toEqual([[0, 999], [1000, 1999], [2000, 2999]]);
});

test("fetchAllPagesStopsAtAnExactMultipleWithAnEmptyPage", async () => {
  const all = Array.from({ length: 1000 }, (_, i) => i);
  const rows = await fetchAllPages<number>(async (from, to) => ({ data: all.slice(from, to + 1), error: null }));
  expect(rows).toHaveLength(1000);
});

test("fetchAllPagesThrowsTheDatabaseError", async () => {
  const boom = new Error("boom");
  await expect(fetchAllPages(async () => ({ data: null, error: boom }))).rejects.toBe(boom);
});
