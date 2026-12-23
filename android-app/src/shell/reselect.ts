import { useEffect } from "react";

/** Tapping the tab you are already on goes to the top of it and reloads. */
const listeners = new Map<string, Set<() => void>>();
export const tellReselected = (tab: string) => listeners.get(tab)?.forEach((tell) => tell());
export function useReselect(tab: string, onReselect: () => void): void {
  useEffect(() => {
    const mine = listeners.get(tab) ?? new Set();
    listeners.set(tab, mine);
    mine.add(onReselect);
    return () => void mine.delete(onReselect);
  }, [tab, onReselect]);
}
