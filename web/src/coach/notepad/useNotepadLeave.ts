// Leaving the notepad. The page and its scores save themselves, so leaving never asks about them: moving to another page
// in the app waits until the page is saved and every score on its way has landed, then goes (NotepadView's onDisappear).
// If a save fails the browser asks "Couldn’t save: <the database's message>. Leave anyway?": OK goes without it, Cancel
// stays on the page with the message showing. A second click while it's saving is ignored. Only a score typed in the entry bar and
// not yet saved with Next asks "Leave without saving?". Closing or reloading the tab can't wait, so the browser's own
// leave warning shows while anything is still saving or typed.
import { useEffect, useRef } from "react";
import { useBlocker } from "react-router-dom";
import { LEAVE_WITHOUT_SAVING } from "../shared/useUnsavedGuard";
import type { Notepad } from "./useNotepad";

export const couldntSave = (reason: string) => `Couldn’t save: ${reason.replace(/\.$/, "")}. Leave anyway?`;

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
      const failure = await n.saveBeforeLeaving();
      if (failure === null || window.confirm(couldntSave(failure))) blocker.proceed();
      else blocker.reset();
    })();
  }, [blocker]);
}
