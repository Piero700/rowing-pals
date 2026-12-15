import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { readColours, storeColours, type CoachColours } from "./coloursStore";
import { readVersion, storeVersion, type CoachVersion } from "./versionStore";

interface VersionValue {
  version: CoachVersion;
  setVersion: (v: CoachVersion) => void;
  colours: CoachColours;
  setColours: (c: CoachColours) => void;
}

const VersionContext = createContext<VersionValue>({ version: "old", setVersion: () => {}, colours: "a", setColours: () => {} });

export function VersionProvider({ children }: { children: ReactNode }) {
  const [version, setState] = useState<CoachVersion>(() => readVersion(window.location.search));
  const setVersion = useCallback((v: CoachVersion) => {
    storeVersion(v);
    setState(v);
  }, []);
  const [colours, setColoursState] = useState<CoachColours>(() => readColours(window.location.search));
  const setColours = useCallback((c: CoachColours) => {
    storeColours(c);
    setColoursState(c);
  }, []);
  const value = useMemo(() => ({ version, setVersion, colours, setColours }), [version, setVersion, colours, setColours]);
  return <VersionContext.Provider value={value}>{children}</VersionContext.Provider>;
}

export const useVersion = (): VersionValue => useContext(VersionContext);
