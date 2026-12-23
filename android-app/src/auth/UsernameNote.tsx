import { useEffect, useState } from "react";
import { normalised, problem } from "@web/rules/username";
import { usernameAvailable } from "@web/setup/setupService";
import { GroupNote } from "@/design/Grouped";
import { space } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { getSupabase } from "@/lib/supabase";

/** Whether a username is free, checked a moment after typing stops. Null while that isn't known. */
export function useUsernameFree(text: string): boolean | null {
  const [found, setFound] = useState<{ text: string; free: boolean } | null>(null);
  useEffect(() => {
    if (!text || problem(text)) return;
    let gone = false;
    const timer = setTimeout(() => {
      // Only a courtesy: saving checks again.
      usernameAvailable(getSupabase(), text).then((free) => !gone && setFound({ text, free }), () => undefined);
    }, 400);
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [text]);
  return found?.text === text ? found.free : null;
}

export function UsernameNote({ text, free }: { text: string; free: boolean | null }) {
  const issue = text ? problem(text) : null;
  if (issue) return <GroupNote error>{issue}</GroupNote>;
  if (free === false) return <GroupNote error>That username is taken. Try another.</GroupNote>;
  if (free) return <Txt kind="meta" colour="success" style={{ paddingHorizontal: space.card }}>{`@${normalised(text)} is free.`}</Txt>;
  return null;
}
