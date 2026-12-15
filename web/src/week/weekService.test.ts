import type { SupabaseClient } from "@supabase/supabase-js";
import { expect, test } from "vitest";
import { comingText, namesText } from "./coming";
import { load, MovedError, respond } from "./weekService";

type Result = { data: unknown; error: unknown };
const ok = (data: unknown): Result => ({ data, error: null });
const bad: Result = { data: null, error: { code: "PGRST202", message: "not found" } };

/** Answers each table and function with what it's given; every filter is passed over. */
function client(answers: Record<string, Result>): SupabaseClient {
  const chain = (name: string): unknown =>
    new Proxy({}, { get: (_t, key) => (key === "then" ? (done: (r: Result) => void) => done(answers[name] ?? ok([])) : () => chain(name)) });
  return {
    auth: { getSession: async () => ({ data: { session: { user: { id: "me" } } }, error: null }) },
    from: chain, rpc: chain,
  } as unknown as SupabaseClient;
}

const TODAY = new Date(2026, 11, 15, 9); // a Tuesday; next week ends on Sunday 27 December
const event = (id: string, day: string, asks = true) => ({ id, name: id, first_day: day, last_day: day, place: null, note: null, asks_availability: asks });
const base = { profiles: ok({ club_id: "c", side: null }), clubs: ok({ week_starts_on: "monday" }) };

test("races after next week that ask are coming up, soonest first, with my answers", async () => {
  const week = await load(client({
    ...base,
    my_events: ok([event("Far", "2027-02-20"), event("Next week", "2026-12-27"), event("Near", "2026-12-28"), event("Not asking", "2027-01-05", false), event("Mine", "2026-12-16")]),
    event_responses: ok([{ event_id: "Near", answer: "yes", reason: "Back by 4" }]),
  }), "this", TODAY);
  expect(week.comingUp?.map((e) => e.id)).toEqual(["Near", "Far"]);
  expect(week.events.map((e) => e.id)).toEqual(["Mine"]);
  expect(week.myEventAnswers.Near).toEqual({ answer: "yes", reason: "Back by 4" });
});

test("before the database has the new function, and if announcements can’t be read, the week still shows", async () => {
  const week = await load(client({ ...base, session_coming: bad, announcements: bad }), "this", TODAY);
  expect([week.keepsNotes, week.coming, week.announcements]).toEqual([false, {}, []]);
});

test("who is coming and the announcements are read", async () => {
  const week = await load(client({
    ...base,
    session_coming: ok([{ practice_id: "p", going: 2, cant: 0, names: ["Jack", "Tom"] }]),
    announcements: ok([{ id: "a", heading: "River closed", message: null, created_at: "2026-12-15T08:00:00Z" }]),
  }), "this", TODAY);
  expect(week.keepsNotes).toBe(true);
  expect(week.coming?.p).toEqual({ going: 2, cant: 0, names: ["Jack", "Tom"] });
  expect(week.announcements?.[0].heading).toBe("River closed");
});

test("the words for who is coming", () => {
  expect(comingText({ going: 0, cant: 0, names: [] })).toBe("No answers yet");
  expect(comingText({ going: 11, cant: 2, names: [] })).toBe("11 coming · 2 can’t");
  expect(comingText({ going: 1, cant: 0, names: ["Jack"] })).toBe("1 coming");
  expect(namesText({ going: 2, cant: 0, names: ["Jack", "Tom"] })).toBe("Jack, Tom");
});

test("an answer is only sent while the session is on the day it was given for", async () => {
  const seen = new Date(2026, 11, 17, 6, 30);
  await expect(respond(client({ my_practices: ok([{ id: "p" }]) }), "p", "going", undefined, seen)).resolves.toBeUndefined();
  await expect(respond(client({ my_practices: ok([]) }), "p", "going", undefined, seen)).rejects.toBeInstanceOf(MovedError);
  await expect(respond(client({ my_practices: { data: null, error: new TypeError("Failed to fetch") } }), "p", "going", undefined, seen)).rejects.toBeInstanceOf(TypeError);
});
