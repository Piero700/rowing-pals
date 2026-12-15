import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { getSupabase } from "../../lib/supabase";
import { boatPhrase } from "../../rules/crewAsk";
import type { ClubMember, Practice, PracticeResponse } from "../rules/calendarTypes";
import { AskCrewDialog } from "./AskCrewDialog";
import { CalIcon } from "./CalIcons";
import { answerOf, crewSummary, loadCrewRequests, type CrewRequest } from "./crewRequests";

const RANK = { going: 0, none: 1, cant: 2 } as const;
const WORDS = { going: "Available", none: "No answer", cant: "Can’t" } as const;

/** Under the picked session on Who's available (decision 131): the crews already asked for, with who has said what, and
 * Ask for a crew until the session starts. Nothing at all until the database has the requests. */
export function AskCrewSection({ practice, audience, members, responses, client, now }: {
  practice: Practice;
  /** Who can be asked: the rowers in view the session is for. */
  audience: readonly ClubMember[];
  /** Every member, to name those asked. */
  members: readonly ClubMember[];
  responses: readonly PracticeResponse[];
  client?: SupabaseClient;
  now: Date;
}) {
  const [requests, setRequests] = useState<CrewRequest[] | null>(null);
  const [sent, setSent] = useState(0);
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    let current = true;
    (async () => {
      try {
        const loaded = await loadCrewRequests(client ?? getSupabase(), practice.id);
        if (current) setRequests(loaded);
      } catch {
        if (current) setRequests(null);
      }
    })();
    return () => {
      current = false;
    };
  }, [client, practice.id, sent]);

  if (!requests) return null;
  return (
    <div className="av-crews">
      {requests.map((request) => {
        const people = members.filter((m) => request.rowerIds.includes(m.id))
          .map((member) => ({ member, answer: answerOf(member.id, responses) ?? ("none" as const) }))
          .sort((a, b) => RANK[a.answer] - RANK[b.answer]);
        return (
          <details key={request.id} className="av-card av-crew">
            <summary>
              <strong>Asked for {boatPhrase(request.boatType)}</strong>
              <span className="av-faint num">{crewSummary(request, responses)}</span>
              <CalIcon name="chevronRight" className="cal-icon cal-icon-faint av-chevron" />
            </summary>
            <ul className="av-people">
              {people.map(({ member, answer }) => (
                <li key={member.id} className="av-crew-person">
                  <span>{member.displayName}</span>
                  <span className={answer === "going" ? "av-crew-yes" : "av-faint"}>{WORDS[answer]}</span>
                </li>
              ))}
            </ul>
          </details>
        );
      })}
      {practice.startsAt > now && (
        <>
          <button type="button" className="cal-head-button av-plan" onClick={() => setAsking(true)}>
            <CalIcon name="megaphone" />
            Ask for a crew
          </button>
          <p className="cal-note">Sends an alert to the rowers you pick, for a boat you want to fill.</p>
        </>
      )}
      {asking && (
        <AskCrewDialog practice={practice} members={audience} responses={responses} client={client} now={now}
          onSent={() => setSent((n) => n + 1)} onClose={() => setAsking(false)} />
      )}
    </div>
  );
}
