// Races (decision 137): /races is the list of the season's races, /races/:eventId a race's own page. The shell's routes
// send both here, as `/races` and `/races/:eventId` or as one `/races/*`.
import type { SupabaseClient } from "@supabase/supabase-js";
import { useLocation, useParams } from "react-router-dom";
import { RacePage } from "./RacePage";
import { RacesList } from "./RacesList";
import "./races.css";

/** The race's id from `/races/:eventId`, however the route was written. */
export function raceIdFrom(params: Readonly<Record<string, string | undefined>>, pathname: string): string | null {
  const id = params.eventId ?? params.id ?? params["*"] ?? pathname.match(/^\/races\/([^/?#]+)/)?.[1];
  return id && id !== "" ? decodeURIComponent(id) : null;
}

export function RacesPage({ clubId, client, now }: { clubId: string; client?: SupabaseClient; now?: Date }) {
  const params = useParams();
  const { pathname } = useLocation();
  const eventId = raceIdFrom(params, pathname);
  if (eventId) return <RacePage key={eventId} clubId={clubId} eventId={eventId} client={client} now={now} />;
  return <RacesList clubId={clubId} client={client} now={now} />;
}
