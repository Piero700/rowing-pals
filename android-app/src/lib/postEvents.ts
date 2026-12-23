import { useEffect, useRef } from "react";

/** What one screen tells the others, so the Feed is right when you go back to it. */
export type PostEvent =
  | { kind: "posted" | "corrected" | "tagged"; id: string }
  | { kind: "deleted"; id: string }
  | { kind: "comments"; id: string; count: number }
  | { kind: "clubChanged" }
  | { kind: "challengesChanged" }
  | { kind: "calendarChanged" };

const listeners = new Set<(event: PostEvent) => void>();
export const tellPosts = (event: PostEvent) => listeners.forEach((tell) => tell(event));
export function usePostEvents(onEvent: (event: PostEvent) => void): void {
  const latest = useRef(onEvent);
  useEffect(() => {
    latest.current = onEvent;
  });
  useEffect(() => {
    const listen = (event: PostEvent) => latest.current(event);
    listeners.add(listen);
    return () => void listeners.delete(listen);
  }, []);
}
