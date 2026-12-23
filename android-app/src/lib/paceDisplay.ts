import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";
import type { PaceDisplay } from "./format";

const KEY = "paceDisplayPreference";
let display: PaceDisplay = "split";
const listeners = new Set<() => void>();
const put = (value: PaceDisplay) => {
  display = value;
  listeners.forEach((tell) => tell());
};
AsyncStorage.getItem(KEY).then((value) => value === "watts" && put("watts"), () => undefined);

const subscribe = (tell: () => void) => {
  listeners.add(tell);
  return () => void listeners.delete(tell);
};
const read = () => display;

/** Splits or watts, everywhere at once. Kept on this phone. */
export function usePaceDisplay() {
  return {
    display: useSyncExternalStore(subscribe, read, read),
    setDisplay: (value: PaceDisplay) => {
      put(value);
      void AsyncStorage.setItem(KEY, value);
    },
  };
}
