import { useCallback, useEffect, useRef, useState } from "react";
import { messageFor } from "@web/auth/authService";
import { tellPosts } from "@/lib/postEvents";
import { getSupabase, rowsOf } from "@/lib/supabase";
import { isBlockedText } from "@/lib/textFilter";
import { currentViewer } from "@/lib/viewer";

export type Comment = { id: string; user_id: string; body: string; created_at: string; profiles: { display_name: string } };
const COLUMNS = "id, user_id, body, created_at, profiles(display_name)";
const NOT_ALLOWED = "42501";

/** A post's comments, oldest first, with new ones arriving while it is open. */
export function useComments(sessionId: string) {
  const [comments, setComments] = useState<Comment[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const told = useRef<number | null>(null);

  const load = useCallback(async () => {
    try {
      setComments(rowsOf<Comment[]>(await getSupabase().from("comments").select(COLUMNS).eq("session_id", sessionId).order("created_at")));
      setError(null);
    } catch (e) {
      setError(messageFor(e));
    }
  }, [sessionId]);

  useEffect(() => {
    void load();
    const client = getSupabase();
    const channel = client
      .channel(`comments-${sessionId}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "comments", filter: `session_id=eq.${sessionId}` }, () => void load())
      .subscribe();
    return () => void client.removeChannel(channel);
  }, [load, sessionId]);

  const count = comments?.length ?? null;
  useEffect(() => {
    if (count === null) return;
    if (told.current !== null && told.current !== count) tellPosts({ kind: "comments", id: sessionId, count });
    told.current = count;
  }, [count, sessionId]);

  /** True when it was sent; false leaves what was typed in the box. */
  const send = async (text: string): Promise<boolean> => {
    const body = text.trim();
    if (!body) return false;
    if (isBlockedText(body)) {
      setError("That comment isn’t allowed. Please rephrase it.");
      return false;
    }
    try {
      const { userId } = await currentViewer();
      const sent = rowsOf<Comment>(await getSupabase().from("comments").insert({ session_id: sessionId, user_id: userId, body }).select(COLUMNS).single());
      setComments((held) => [...(held ?? []).filter((comment) => comment.id !== sent.id), sent]);
      setError(null);
      return true;
    } catch (e) {
      const refused = (e as { code?: string }).code === NOT_ALLOWED;
      setError(refused ? "Only this rower’s friends (you follow each other) and clubmates can comment." : messageFor(e));
      return false;
    }
  };
  return { comments, error, send, reload: load };
}
