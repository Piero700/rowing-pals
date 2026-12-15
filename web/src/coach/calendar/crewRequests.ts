// Asking for a crew (decision 131; docs/migrations/2026-12-15-attendance-and-crews.sql).
import type { SupabaseClient } from "@supabase/supabase-js";
import type { BoatType } from "../rules/boatType";
import type { PracticeAnswer, PracticeResponse } from "../rules/calendarTypes";
import { call, optStr, str, type Json } from "./calendarService";

export interface CrewRequest {
  id: string;
  boatType: string;
  rowerIds: string[];
}

/** The requests for one session, newest first; null when the database has none to offer yet (its migration hasn't run). */
export async function loadCrewRequests(client: SupabaseClient, practiceId: string): Promise<CrewRequest[] | null> {
  const { data, error } = await client.from("crew_requests").select("id, boat_type, asked_at, crew_request_rowers(user_id)")
    .eq("practice_id", practiceId).order("asked_at", { ascending: false });
  if (error) return null;
  return ((data ?? []) as Json[]).map((r) => ({
    id: str(r, "id"),
    boatType: optStr(r.boat_type) ?? "",
    rowerIds: (Array.isArray(r.crew_request_rowers) ? (r.crew_request_rowers as Json[]) : []).map((x) => str(x, "user_id")),
  }));
}

export async function askForCrew(client: SupabaseClient, practiceId: string, boatType: BoatType, rowerIds: string[]): Promise<void> {
  await call(client, "ask_for_crew", { p_practice: practiceId, p_boat_type: boatType, p_rowers: rowerIds });
}

export const answerOf = (userId: string, responses: readonly PracticeResponse[]): PracticeAnswer | null =>
  responses.find((r) => r.userId === userId)?.answer ?? null;

/** "3 of 9 available · 4 no answer". */
export function crewSummary(request: CrewRequest, responses: readonly PracticeResponse[]): string {
  const answers = request.rowerIds.map((id) => answerOf(id, responses));
  const waiting = answers.filter((a) => a === null).length;
  const start = `${answers.filter((a) => a === "going").length} of ${answers.length} available`;
  return waiting === 0 ? start : `${start} · ${waiting} no answer`;
}
