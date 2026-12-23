import { useSyncExternalStore } from "react";
import type { NativeScrollEvent, NativeSyntheticEvent } from "react-native";

const HIDE_AFTER = 32;
const SHOW_AFTER = 12;

/** The tab bar shrinks to the Log button as you scroll down and comes back as you scroll up. */
export function makeBarVisibility() {
  let expanded = true;
  let last = 0;
  let travelled = 0;
  let direction = 0;
  const listeners = new Set<() => void>();
  const set = (value: boolean) => {
    if (value === expanded) return;
    expanded = value;
    listeners.forEach((tell) => tell());
  };
  return {
    isExpanded: () => expanded,
    subscribe: (tell: () => void) => {
      listeners.add(tell);
      return () => void listeners.delete(tell);
    },
    show: () => {
      last = 0;
      travelled = 0;
      set(true);
    },
    scrolled: (y: number) => {
      const moved = y - last;
      last = y;
      if (y <= 0) {
        travelled = 0;
        direction = 0;
        return set(true);
      }
      if (Math.abs(moved) <= 0.5) return;
      const now = moved > 0 ? 1 : -1;
      if (now !== direction) travelled = 0;
      direction = now;
      travelled += Math.abs(moved);
      if (now === 1 && travelled > HIDE_AFTER) set(false);
      if (now === -1 && travelled > SHOW_AFTER) set(true);
    },
  };
}

export const barVisibility = makeBarVisibility();
export const useBarExpanded = () => useSyncExternalStore(barVisibility.subscribe, barVisibility.isExpanded, barVisibility.isExpanded);
/** For a tab screen's list: `onScroll={trackBar} scrollEventThrottle={16}`. */
export const trackBar = (event: NativeSyntheticEvent<NativeScrollEvent>) => barVisibility.scrolled(event.nativeEvent.contentOffset.y);
