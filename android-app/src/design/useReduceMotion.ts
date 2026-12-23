import { useEffect, useState } from "react";
import { AccessibilityInfo } from "react-native";

export function useReduceMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduced, () => undefined);
    const watching = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduced);
    return () => watching.remove();
  }, []);
  return reduced;
}
