import { createRef, type ComponentRef, type RefObject } from "react";
import type { View } from "react-native";

type Target = RefObject<ComponentRef<typeof View> | null>;
const targets = new Map<string, Target>();
/** What a card of the tour can point at: a tab by its key, or "log". */
export function tourTarget(key: string): Target {
  const target = targets.get(key) ?? createRef();
  targets.set(key, target);
  return target;
}

const listeners = new Set<() => void>();
export const replayTour = () => listeners.forEach((start) => start());
export function onReplay(start: () => void): () => void {
  listeners.add(start);
  return () => void listeners.delete(start);
}

export type TourStep = { target: string; title: string; body: string };
const STEPS: readonly TourStep[] = [
  { target: "index", title: "Your club’s sessions", body: "Sessions from your clubmates and the people you follow. React and comment on them." },
  { target: "log", title: "Log a session", body: "Take a photo of the erg monitor after a piece. The app reads the time, distance, split and rate; check them, then post." },
  { target: "rankings", title: "See where you stand", body: "Your club’s volume, test results and challenges. Pieces at a test distance or time go on the leaderboards by themselves." },
  { target: "calendar", title: "Your week", body: "Practices, races and workouts your coaches set. Say whether you’re available." },
  { target: "profile", title: "Your progress", body: "Your personal bests, predicted 2k and 5k, and your streak. Settings are here too." },
];
/** Someone who only coaches has no Log button to point at. */
export const stepsFor = (isRower: boolean): readonly TourStep[] => (isRower ? STEPS : STEPS.filter((step) => step.target !== "log"));
