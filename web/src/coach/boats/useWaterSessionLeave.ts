// Leaving the water session screen. It saves itself, so moving to another page in the app waits until it is saved, then
// goes. If the save fails the browser asks "Couldn’t save: <reason>. Leave anyway?": OK goes without it, Cancel stays on
// the page with the message showing. Closing or reloading the tab can't wait, so the browser's own leave warning shows
// while there is anything unsaved. (The same shape as the notepad's useNotepadLeave.)
import { useEffect, useRef } from "react";
import { useBlocker } from "react-router-dom";
import { couldntSave } from "../notepad/useNotepadLeave";

interface Leavable {
  isDirty: () => boolean;
  saveBeforeLeaving: () => Promise<string | null>;
  hasUnsavedChanges: boolean;
}

export function useWaterSessionLeave(s: Leavable): void {
  const current = useRef(s);
  current.current = s;

  useEffect(() => {
    if (!s.hasUnsavedChanges) return;
    const warn = (event: BeforeUnloadEvent) => {
      if (!current.current.isDirty()) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [s.hasUnsavedChanges]);

  const blocker = useBlocker(() => current.current.isDirty());
  const handling = useRef(false);
  useEffect(() => {
    if (blocker.state !== "blocked") {
      handling.current = false;
      return;
    }
    if (handling.current) return;
    handling.current = true;
    void (async () => {
      const reason = await current.current.saveBeforeLeaving();
      if (reason === null || window.confirm(couldntSave(reason))) blocker.proceed();
      else blocker.reset();
    })();
  }, [blocker]);
}
