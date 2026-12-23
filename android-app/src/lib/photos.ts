import { getSupabase } from "./supabase";

const LIFETIME_MS = 50 * 60_000;
type Bucket = "monitors" | "selfies";
const held = new Map<string, { url: string; at: number }>();
const keyOf = (bucket: Bucket, path: string) => `${bucket}/${path}`;

/** Links to private photos, by path. A photo that can't be opened is left out. Links last an hour and are reused until then. */
export async function photoUrls(bucket: Bucket, paths: readonly string[]): Promise<ReadonlyMap<string, string>> {
  const fresh = (path: string) => {
    const link = held.get(keyOf(bucket, path));
    return link && Date.now() - link.at < LIFETIME_MS ? link.url : null;
  };
  const missing = [...new Set(paths)].filter((path) => !fresh(path));
  if (missing.length > 0) {
    const { data } = await getSupabase().storage.from(bucket).createSignedUrls(missing, 3600);
    for (const item of data ?? []) {
      if (item.path && item.signedUrl && !item.error) held.set(keyOf(bucket, item.path), { url: item.signedUrl, at: Date.now() });
    }
  }
  return new Map(paths.flatMap((path) => {
    const url = fresh(path);
    return url ? [[path, url] as const] : [];
  }));
}

export const selfiePath = (userId: string, sessionId: string) => `${userId.toLowerCase()}/${sessionId.toLowerCase()}.jpg`;
