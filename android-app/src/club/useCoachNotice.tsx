import { useState } from "react";
import { coachesOf, type ClubCoach } from "@/onboarding/clubService";
import { CoachNotice } from "@/onboarding/CoachNotice";
import { getSupabase } from "@/lib/supabase";

type Notice = { clubName: string; coaches: ClubCoach[]; action: string; go: () => void };

/** Says what a club's coaches will see before anyone joins it. A club without coaches goes straight on. */
export function useCoachNotice() {
  const [notice, setNotice] = useState<Notice | null>(null);
  const ask = async (club: { id: string; name: string }, action: string, go: () => void) => {
    const coaches = await coachesOf(getSupabase(), club.id);
    if (coaches.length === 0) go();
    else setNotice({ clubName: club.name, coaches, action, go });
  };
  const sheet = notice ? (
    <CoachNotice clubName={notice.clubName} coaches={notice.coaches} action={notice.action} onCancel={() => setNotice(null)} onContinue={() => {
      setNotice(null);
      notice.go();
    }} />
  ) : null;
  return { ask, sheet };
}
