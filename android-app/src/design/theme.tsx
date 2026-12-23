import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useColorScheme } from "react-native";
import { palettes, type Colours } from "./tokens";

export type Appearance = "dark" | "light" | "system";
const KEY = "appearance";

type Theme = { colours: Colours; isDark: boolean; appearance: Appearance; setAppearance: (value: Appearance) => void };
const ThemeContext = createContext<Theme | null>(null);

/** Dark is the app's main look, so it is what a new phone starts in, whatever the phone is set to. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [appearance, setStored] = useState<Appearance>("dark");
  const system = useColorScheme();
  useEffect(() => {
    AsyncStorage.getItem(KEY).then((value) => {
      if (value === "dark" || value === "light" || value === "system") setStored(value);
    }, () => undefined);
  }, []);
  const isDark = appearance === "system" ? system !== "light" : appearance === "dark";
  const theme = useMemo<Theme>(() => ({
    colours: isDark ? palettes.dark : palettes.light,
    isDark,
    appearance,
    setAppearance: (value) => {
      setStored(value);
      void AsyncStorage.setItem(KEY, value);
    },
  }), [appearance, isDark]);
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  const theme = useContext(ThemeContext);
  if (!theme) throw new Error("useTheme needs a ThemeProvider above it.");
  return theme;
}

export const useColours = () => useTheme().colours;
