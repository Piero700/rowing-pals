import { expect, it, vi } from "vitest";
import { changedDetails, defaultRules, loadMySafety, type SafetyDraft } from "./safetyService";
import type { SupabaseClient } from "@supabase/supabase-js";

const draft: SafetyDraft = { emergencyName: "Mum", emergencyPhone: "07700", emergencyRelation: "", medicalNotes: "Asthma", brNumber: "AB1", carDriver: false };

it("sendsOnlyWhatChangedAndClearsWithEmptyText", () => {
  expect(changedDetails(draft, draft)).toEqual({});
  expect(changedDetails(draft, { ...draft, medicalNotes: "  ", carDriver: true })).toEqual({ medical_notes: "", car_driver: true });
  expect(changedDetails(draft, { ...draft, brNumber: "ab1" })).toEqual({});
  expect(changedDetails(draft, { ...draft, brNumber: "cd2" })).toEqual({ br_number: "CD2" });
});

it("theDefaultsAskForABritishRowingNumberOnlyFromSeniors", () => {
  expect(defaultRules("novice").needsBrToRace).toBe(false);
  expect(defaultRules("senior").needsBrToRace).toBe(true);
});

it("hidesWhenTheDatabaseHasNoSafetyDetailsYet", async () => {
  const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: { code: "PGRST202", message: "not found" } }) } as unknown as SupabaseClient;
  expect(await loadMySafety(client, { id: "u1" })).toBeNull();
});

it("readsTheRowersOwnRowWithBlanksForNothingSaved", async () => {
  const client = { rpc: vi.fn().mockResolvedValue({ data: [{ user_id: "u1", emergency_name: null, medical_notes: "Asthma", car_driver: true }], error: null }) } as unknown as SupabaseClient;
  const got = await loadMySafety(client, { id: "u1" });
  expect(got).toMatchObject({ emergencyName: "", medicalNotes: "Asthma", carDriver: true, swimTestOn: null });
  expect(client.rpc).toHaveBeenCalledWith("safety_details", { p_users: ["u1"] });
});
