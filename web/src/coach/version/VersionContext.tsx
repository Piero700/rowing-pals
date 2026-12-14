import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { readVersion, storeVersion, type CoachVersion } from "./versionStore";

interface VersionValue {
  version: CoachVersion;
  setVersion: (v: CoachVersion) => void;
}

const VersionContext = createContext<VersionValue>({ version: "old", setVersion: () => {} });

export function VersionProvider({ children }: { children: ReactNode }) {
  const [version, setState] = useState<CoachVersion>(() => readVersion(window.location.search));
  const setVersion = useCallback((v: CoachVersion) => {
    storeVersion(v);
    setState(v);
  }, []);
  const value = useMemo(() => ({ version, setVersion }), [version, setVersion]);
  return <VersionContext.Provider value={value}>{children}</VersionContext.Provider>;
}

export const useVersion = (): VersionValue => useContext(VersionContext);
