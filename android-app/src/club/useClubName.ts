import { useEffect, useState } from "react";
import { clubNameIsFree } from "@web/coach/club/clubService";
import { problem, tidied } from "@web/coach/rules/clubNameRules";
import { getSupabase } from "@/lib/supabase";

/** Whether another club already has this name, checked a moment after typing stops. Saving checks again. */
export function useNameTaken(name: string, except?: string): boolean {
  const [taken, setTaken] = useState<string | null>(null);
  useEffect(() => {
    if (problem(name)) return;
    let gone = false;
    const timer = setTimeout(() => {
      clubNameIsFree(getSupabase(), tidied(name), except).then((free) => !gone && setTaken(free ? null : name), () => undefined);
    }, 400);
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [name, except]);
  return taken === name;
}
