import { useEffect, useSyncExternalStore } from "react";
import { getSupabase, isConfigured, rowsOf } from "./supabase";

const LIFETIME_MS = 50 * 60_000;
const MISSING_LIFETIME_MS = 60_000;
const urls = new Map<string, string>();
const fetchedAt = new Map<string, number>();
const listeners = new Set<() => void>();
let pending = new Set<string>();
let timer: ReturnType<typeof setTimeout> | null = null;

function load(id: string): void {
  const at = fetchedAt.get(id);
  if (at !== undefined && Date.now() - at < (urls.has(id) ? LIFETIME_MS : MISSING_LIFETIME_MS)) return;
  pending.add(id);
  timer ??= setTimeout(() => void flush(), 40);
}

/** Every picture asked for in the same moment goes in one request. */
async function flush(): Promise<void> {
  timer = null;
  const ids = [...pending];
  pending = new Set();
  ids.forEach((id) => fetchedAt.set(id, Date.now()));
  try {
    const client = getSupabase();
    const rows = rowsOf<{ id: string; avatar_path: string | null }[]>(await client.from("profiles").select("id, avatar_path").in("id", ids));
    const byPath = new Map<string, string>();
    for (const row of rows) {
      if (row.avatar_path) byPath.set(row.avatar_path, row.id);
      else urls.delete(row.id);
    }
    if (byPath.size > 0) {
      const { data } = await client.storage.from("avatars").createSignedUrls([...byPath.keys()], 3600);
      for (const item of data ?? []) {
        const id = item.path ? byPath.get(item.path) : undefined;
        if (id && item.signedUrl) urls.set(id, item.signedUrl);
      }
    }
  } catch {
    ids.forEach((id) => fetchedAt.delete(id));
  }
  listeners.forEach((tell) => tell());
}

export function refreshAvatar(id: string): void {
  fetchedAt.delete(id);
  load(id);
}

const subscribe = (tell: () => void) => {
  listeners.add(tell);
  return () => void listeners.delete(tell);
};

export function useAvatarUrl(id: string | null | undefined): string | null {
  useEffect(() => {
    if (id && isConfigured) load(id);
  }, [id]);
  const read = () => (id ? (urls.get(id) ?? null) : null);
  return useSyncExternalStore(subscribe, read, read);
}
