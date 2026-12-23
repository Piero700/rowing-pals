import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";
import { isoDay } from "@/lib/dates";
import { helperText } from "@/lib/prefs";
import type { Colours, TypeName } from "./tokens";
import { Txt } from "./Txt";

const KEY = "guidanceOpenedDays";
const DAYS = 7;
let isNew = true;
const listeners = new Set<() => void>();
const subscribe = (tell: () => void) => {
  listeners.add(tell);
  return () => void listeners.delete(tell);
};

/** Called when the app opens. Helper text goes by itself after seven days of use. */
export async function countOpenedDay(): Promise<void> {
  try {
    const days = (await AsyncStorage.getItem(KEY))?.split(",").filter(Boolean) ?? [];
    const today = isoDay(new Date());
    // The seventh day still shows it: the days before today are what count.
    isNew = days.filter((day) => day !== today).length < DAYS;
    listeners.forEach((tell) => tell());
    if (!days.includes(today) && days.length < DAYS) await AsyncStorage.setItem(KEY, [...days, today].join(","));
  } catch {
    // Helper text just stays on.
  }
}

export function useHints(): boolean {
  const [choice] = helperText.use();
  const fresh = useSyncExternalStore(subscribe, () => isNew, () => isNew);
  return choice === "auto" ? fresh : choice === "on";
}

/** An explanation, gone once helper text is off. Never an error, or anything needed to use the screen. */
export function Hint({ children, kind = "label", colour = "inkSecondary" }: { children: string; kind?: TypeName; colour?: keyof Colours }) {
  return useHints() ? <Txt kind={kind} colour={colour}>{children}</Txt> : null;
}
