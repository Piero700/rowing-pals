import type { SupabaseClient } from "@supabase/supabase-js";
import { Navigate, useParams } from "react-router-dom";
import { ChallengeDetailPage } from "./ChallengeDetailPage";
import { ChallengeEditorPage } from "./ChallengeEditorPage";
import { ErgEventDetailPage } from "./ErgEventDetailPage";
import { ErgEventEditorPage } from "./ErgEventEditorPage";

/** `/challenges/new` is a new challenge, `/challenges/<id>` one challenge, `/challenges/<id>/edit` its editor; an erg event is the
 * same under `/challenges/event/`: `new`, `<id>` and `<id>/edit`. The page reads
 * the address and passes the id down as a prop; the editor and detail are keyed by it so one never shows over another. The
 * list itself is on the Club page. */
export function ChallengesPage({ clubId, client, now }: { clubId: string; client?: SupabaseClient; now?: Date }) {
  const [first = "", second = "", third = ""] = (useParams()["*"] ?? "").split("/").map(decodeURIComponent);
  if (first === "") return <Navigate to="/club" replace />;
  if (first === "event") {
    if (second === "") return <Navigate to="/club" replace />;
    if (second === "new") return <ErgEventEditorPage key="event-new" eventId={null} client={client} now={now} />;
    if (third === "edit") return <ErgEventEditorPage key={`event-edit-${second}`} eventId={second} client={client} now={now} />;
    return <ErgEventDetailPage key={`event-${second}`} clubId={clubId} eventId={second} client={client} now={now} />;
  }
  if (first === "new") return <ChallengeEditorPage key="new" clubId={clubId} challengeId={null} client={client} now={now} />;
  if (second === "edit") return <ChallengeEditorPage key={`edit-${first}`} clubId={clubId} challengeId={first} client={client} now={now} />;
  return <ChallengeDetailPage key={first} clubId={clubId} challengeId={first} client={client} now={now} />;
}
