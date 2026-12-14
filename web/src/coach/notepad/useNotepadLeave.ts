// Leaving the notepad. The page and its scores save themselves, so leaving never asks about them: moving to another page
// in the app waits until the page is saved and every score on its way has landed, then goes (NotepadView's onDisappear).
// If a save fails the coach stays on the page and the database's message shows. Only a score typed in the entry bar and
// not yet saved with Next asks "Leave without saving?". Closing or reloading the tab can't wait, so the browser's own
// leave warning shows while anything is still saving or typed.
import { useEffect, useRef } from "react";
import { useBlocker } from "react-router-dom";
import { LEAVE_WITHOUT_SAVING } from "../shared/useUnsavedGuard";
import type { Notepad } from "./useNotepad";

export function useNotepadLeave(np: Notepad): void {
  const current = useRef(np);
  current.current = np;

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (!current.current.hasTyped && !current.current.isSaving()) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  const blocker = useBlocker(() => current.current.hasTyped || current.current.isSaving());
  const handling = useRef(false);
  useEffect(() => {
    if (blocker.state !== "blocked") {
      handling.current = false;
      return;
    }
    if (handling.current) return;
    handling.current = true;
    void (async () => {
      const n = current.current;
      if (n.hasTyped && !window.confirm(LEAVE_WITHOUT_SAVING)) {
        blocker.reset();
        return;
      }
      if (await n.saveBeforeLeaving()) blocker.proceed();
      else blocker.reset();
    })();
  }, [blocker]);
}
