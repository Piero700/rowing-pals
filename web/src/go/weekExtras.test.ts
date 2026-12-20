import { expect, it } from "vitest";
import { fakeClient } from "./fakeClient";
import { loadWeekExtras } from "./weekExtras";

const profile = { data: { club_id: "c1", category: "novice", is_rower: true }, error: null };
const now = new Date(2026, 11, 20, 12);

it("hidesEverythingNewWhereTheMigrationHasNotRun", async () => {
  const { client } = fakeClient({ profiles: profile, clubs: { data: null, error: { code: "42703" } } });
  const got = await loadWeekExtras(client, now);
  expect(got).toMatchObject({ available: false, water: null, toDo: [], club: { roles: null, documents: null, fleet: null } });
});

it("neverStopsTheWeekWhenTheRowerCannotBeRead", async () => {
  expect(await loadWeekExtras({} as never, now)).toBeNull();
});

it("buildsTheWaterFlagToDoAndYourClub", async () => {
  const { client } = fakeClient(
    {
      profiles: { data: [{ club_id: "c1", category: "novice", is_rower: true, id: "k1", display_name: "Kim Lee" }], error: null },
      clubs: { data: { water_flag: "amber", water_note: "crews of 8 and 4 only" }, error: null },
      fees: { data: [{ id: "f1", title: "Membership", kind: "group", audience: "club", amount_pence: 12000, due_on: "2026-12-11", how_to_pay: "Bank transfer", can_pay_in_parts: false, places: null, signup_by: null, closed_at: null, race_event_id: null }], error: null },
      fee_members: { data: [{ fee_id: "f1", status: "owed", amount_due_pence: 12000, amount_paid_pence: 0 }], error: null },
      fee_squads: { data: [], error: null },
      fee_people: { data: [], error: null },
      squad_members: { data: [], error: null },
      club_safety_rules: { data: [{ category: "novice", needs_swim_test: true, needs_capsize_drill: true, needs_contact: true, needs_br_to_race: false }], error: null },
      club_committee: { data: [{ id: "r1", title: "Welfare officer", user_id: "k1", shown_to_rowers: true, duty: "welfare" }, { id: "r2", title: "Treasurer", user_id: null, shown_to_rowers: false }], error: null },
      club_documents: { data: [{ id: "d1", title: "Club rules", kind: "link", url: "https://x.org" }], error: null },
      fleet_items: { data: [{ id: "b1", kind: "boat", name: "Yare", condition: "ok" }], error: null },
    },
    {
      safety_details: { data: [{ user_id: "u1", emergency_name: null, emergency_phone: null, swim_test_on: null }], error: null },
      my_events: { data: [], error: null },
    },
  );
  const got = await loadWeekExtras(client, now);
  expect(got?.available).toBe(true);
  expect(got?.water).toEqual({ flag: "amber", note: "crews of 8 and 4 only" });
  expect(got?.toDo.map((t) => t.kind)).toEqual(["owe", "contact", "swim"]);
  expect(got?.club.roles).toEqual([{ id: "r1", title: "Welfare officer", person: "Kim Lee", duty: "welfare" }]);
  expect(got?.club.documents).toHaveLength(1);
  expect(got?.club.fleet).toHaveLength(1);
});
