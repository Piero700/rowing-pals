import type { SupabaseClient } from "@supabase/supabase-js";
import { Navigate, useParams } from "react-router-dom";
import { ChallengeDetailPage } from "./ChallengeDetailPage";
import { ChallengeEditorPage } from "./ChallengeEditorPage";

/** `/challenges/new` is a new challenge, `/challenges/<id>` one challenge, `/challenges/<id>/edit` its editor. The page reads
 * the address and passes the id down as a prop; the editor and detail are keyed by it so one never shows over another. The
 * list itself is on the Club page. */
export function ChallengesPage({ clubId, client, now }: { clubId: string; client?: SupabaseClient; now?: Date }) {
  const [first = "", second = ""] = (useParams()["*"] ?? "").split("/").map(decodeURIComponent);
  if (first === "") return <Navigate to="/club" replace />;
  if (first === "new") return <ChallengeEditorPage key="new" clubId={clubId} challengeId={null} client={client} now={now} />;
  if (second === "edit") return <ChallengeEditorPage key={`edit-${first}`} clubId={clubId} challengeId={first} client={client} now={now} />;
  return <ChallengeDetailPage key={first} clubId={clubId} challengeId={first} client={client} now={now} />;
}
