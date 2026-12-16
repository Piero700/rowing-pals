import { useEffect } from "react";
import { useBlocker } from "react-router-dom";

export const LEAVE_WITHOUT_SAVING = "Leave without saving?";

/** While `dirty`, closing the tab shows the browser's leave warning and moving to another page asks "Leave without saving?". Needs a data router. With
 * `samePage`, a change of the address after its "?" doesn't ask: a filter picked beside the form leaves the form where it is. A list names
 * the only params that may change without asking. Going "back" to the very same address (the entry a panel
 * over the page adds) never asks, as nothing is left. */
export function useUnsavedGuard(dirty: boolean, samePage: boolean | readonly string[] = false): void {
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const blocker = useBlocker(({ currentLocation, nextLocation }) => {
    if (!dirty || currentLocation.pathname !== nextLocation.pathname) return dirty;
    if (typeof samePage === "boolean") return !samePage && currentLocation.search !== nextLocation.search;
    const rest = (search: string) => {
      const params = new URLSearchParams(search);
      for (const name of samePage) params.delete(name);
      return params.toString();
    };
    return rest(currentLocation.search) !== rest(nextLocation.search);
  });
  useEffect(() => {
    if (blocker.state !== "blocked") return;
    if (window.confirm(LEAVE_WITHOUT_SAVING)) blocker.proceed();
    else blocker.reset();
  }, [blocker]);
}
