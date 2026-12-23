import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";

type Pref<Value extends string> = { use: () => [Value, (value: Value) => void]; get: () => Value; set: (value: Value) => void; ready: Promise<void> };

/** A choice kept on this phone, the same everywhere it is shown. Anything unknown in storage counts as the default. */
export function pref<Value extends string>(key: string, values: readonly Value[], start: Value): Pref<Value> {
  let now = start;
  let changed = false;
  const listeners = new Set<() => void>();
  const put = (value: Value) => {
    now = value;
    listeners.forEach((tell) => tell());
  };
  const get = () => now;
  const set = (value: Value) => {
    changed = true;
    put(value);
    void AsyncStorage.setItem(key, value).catch(() => undefined);
  };
  const subscribe = (tell: () => void) => {
    listeners.add(tell);
    return () => void listeners.delete(tell);
  };
  const ready = AsyncStorage.getItem(key).then((saved) => {
    const known = values.find((value) => value === saved);
    if (known !== undefined && !changed) put(known);
  }, () => undefined);
  return { use: () => [useSyncExternalStore(subscribe, get, get), set], get, set, ready };
}

export const selfieByDefault = pref("selfieByDefault", ["on", "off"], "on");
export const captureMode = pref("captureMode", ["together", "oneAtATime"], "together");
export type Corner = "topLeading" | "topTrailing" | "bottomLeading" | "bottomTrailing";
export const CORNERS: readonly { value: Corner; name: string }[] = [
  { value: "topLeading", name: "Top left" }, { value: "topTrailing", name: "Top right" }, { value: "bottomLeading", name: "Bottom left" }, { value: "bottomTrailing", name: "Bottom right" },
];
export const insetCorner = pref<Corner>("insetCornerPreference", CORNERS.map((c) => c.value), "topTrailing");
/** Helper text: the person's own choice, or "auto" until they make one. */
export const helperText = pref("guidanceChoice", ["auto", "on", "off"], "auto");
export const distanceUnit = pref("distanceUnitPreference", ["metres", "kilometres"], "metres");
/** Whose boats the Calendar shows, for those who may see the whole club's (coaches, admins and coxes). */
export const waterScope = pref("waterCalendarScope", ["club", "mine"], "club");
/** Whether this phone has shown the first-run tour. */
export const tourSeen = pref("tourSeenRowing", ["no", "yes"], "no");
