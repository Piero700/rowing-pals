import { useEffect } from "react";
import { useBlocker } from "react-router-dom";

export const LEAVE_WITHOUT_SAVING = "Leave without saving?";

/** While `dirty`, closing the tab shows the browser's leave warning and moving to another page asks "Leave without saving?". Needs a data router. */
export function useUnsavedGuard(dirty: boolean): void {
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const blocker = useBlocker(dirty);
  useEffect(() => {
    if (blocker.state !== "blocked") return;
    if (window.confirm(LEAVE_WITHOUT_SAVING)) blocker.proceed();
    else blocker.reset();
  }, [blocker]);
}
