/** Reads every row of a query that the database caps at 1,000 per request, one page after another. */
export async function fetchAllPages<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
  size = 1000,
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += size) {
    const { data, error } = await page(from, from + size - 1);
    if (error) throw error;
    const got = data ?? [];
    rows.push(...got);
    if (got.length < size) return rows;
  }
}
