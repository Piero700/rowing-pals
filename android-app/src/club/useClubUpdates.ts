import { useEffect, useRef } from "react";
import { AppState } from "react-native";
import { usePostEvents } from "@/lib/postEvents";
import { getSupabase } from "@/lib/supabase";

const TABLES = ["profiles", "clubs", "club_join_requests", "club_invites"];
/** Several rows often change together, so they count as one change. */
const SETTLE_MS = 400;
let opened = 0;

/** Runs again whenever someone joins, asks, answers or is changed in the club, and when the app comes back on screen. */
export function useClubUpdates(onChange: () => Promise<void> | void): void {
  const latest = useRef(onChange);
  useEffect(() => {
    latest.current = onChange;
  });
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const changed = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void latest.current(), SETTLE_MS);
    };
    const client = getSupabase();
    opened += 1;
    const channel = client.channel(`clubs-${opened}`);
    for (const table of TABLES) channel.on("postgres_changes", { event: "*", schema: "public", table }, changed);
    channel.subscribe();
    const state = AppState.addEventListener("change", (now) => now === "active" && changed());
    return () => {
      clearTimeout(timer);
      state.remove();
      void client.removeChannel(channel);
    };
  }, []);
  usePostEvents((event) => {
    if (event.kind === "clubChanged") void latest.current();
  });
}
