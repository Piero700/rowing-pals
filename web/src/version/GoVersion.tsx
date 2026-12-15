import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import { versionStore, type WebVersion } from "../lib/versionStore";

// /go's New version / Old version switch (decision 127): its own keys, so the coach app's switch never flips it.
export const goVersionStore = versionStore("rp.go.version", "rp.go.version.tab");

/** The class that turns on the dense look. On <html>, so the page background and overscroll take it too. */
export const GO_NEW_CLASS = "go-v2";

interface GoVersionValue {
  version: WebVersion;
  setVersion: (v: WebVersion) => void;
}

const GoVersionContext = createContext<GoVersionValue>({ version: "old", setVersion: () => {} });

export function GoVersionProvider({ children }: { children: ReactNode }) {
  const [version, setState] = useState<WebVersion>(() => goVersionStore.read(window.location.search));
  const setVersion = useCallback((v: WebVersion) => {
    goVersionStore.store(v);
    setState(v);
  }, []);
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.classList.toggle(GO_NEW_CLASS, version === "new");
    return () => root.classList.remove(GO_NEW_CLASS);
  }, [version]);
  const value = useMemo(() => ({ version, setVersion }), [version, setVersion]);
  return <GoVersionContext.Provider value={value}>{children}</GoVersionContext.Provider>;
}

export const useGoVersion = (): GoVersionValue => useContext(GoVersionContext);
