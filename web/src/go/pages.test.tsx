import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ClubPage } from "./ClubPage";
import { fakeClient } from "./fakeClient";
import { FeePage } from "./FeePage";
import { RacePage } from "./RacePage";
import { ReportDamagePage } from "./ReportDamagePage";
import { SafetyPage } from "./SafetyPage";

let client: SupabaseClient;
vi.mock("../lib/supabase", () => ({ getSupabase: () => client }));

const me = { data: [{ club_id: "c1", category: "senior", is_rower: true, id: "u1", display_name: "Me" }], error: null };
const feeRow = { id: "f1", title: "Membership 2026/27", kind: "group", audience: "club", amount_pence: 12000, due_on: "2099-12-11",
  how_to_pay: "Bank transfer\nReference your name + SUBS", can_pay_in_parts: true, places: null, signup_by: null, closed_at: null, race_event_id: null };
const owed = { fee_id: "f1", status: "owed", amount_due_pence: 12000, amount_paid_pence: 0 };
const feeTables = (fees: unknown[], members: unknown[], extra = {}) => ({
  profiles: me, fees: { data: fees, error: null }, fee_members: { data: members, error: null }, fee_squads: { data: [], error: null },
  fee_people: { data: [], error: null }, squad_members: { data: [], error: null }, ...extra,
});

const at = (path: string, route: string, page: JSX.Element) =>
  render(<MemoryRouter initialEntries={[path]}><Routes><Route path={route} element={page} /></Routes></MemoryRouter>);

describe("a fee’s page", () => {
  it("showsWhatIsOwedHowToPayAndIHavePaid", async () => {
    const fake = fakeClient(feeTables([feeRow], [owed]), { fee_says_paid: { data: null, error: null } });
    client = fake.client;
    at("/fee/f1", "/fee/:feeId", <FeePage />);
    expect(await screen.findByRole("heading", { name: "Membership 2026/27" })).toBeInTheDocument();
    expect(screen.getByText("Not paid")).toBeInTheDocument();
    expect(screen.getByText(/Reference your name \+ SUBS/)).toBeInTheDocument();
    expect(screen.getByText("You can pay this in parts.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "I’ve paid" }));
    fireEvent.change(screen.getByLabelText("How you paid (optional)"), { target: { value: "Cash to Jo" } });
    fireEvent.click(screen.getByRole("button", { name: "I’ve paid" }));
    await waitFor(() => expect(fake.rpc).toHaveBeenCalledWith("fee_says_paid", { p_fee: "f1", p_how: "Cash to Jo" }));
    expect(await screen.findByText("Thanks. Your treasurer will check it and mark it paid.")).toBeInTheDocument();
  });

  it("aSignUpAsksForAPlace", async () => {
    const fake = fakeClient(feeTables([{ ...feeRow, kind: "signup", amount_pence: 18500, places: 20, signup_by: "2099-01-15" }], []), {
      fee_places_taken: { data: [{ fee_id: "f1", taken: 14 }], error: null },
      fee_answer: { data: null, error: null },
    });
    client = fake.client;
    at("/fee/f1", "/fee/:feeId", <FeePage />);
    expect(await screen.findByText("6 places left")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "I want a place" }));
    await waitFor(() => expect(fake.rpc).toHaveBeenCalledWith("fee_answer", { p_fee: "f1", p_yes: true }));
  });

  it("aFeeForSomeoneElseSaysSo", async () => {
    client = fakeClient(feeTables([{ ...feeRow, audience: "people" }], [])).client;
    at("/fee/f1", "/fee/:feeId", <FeePage />);
    expect(await screen.findByText("This fee isn’t for you.")).toBeInTheDocument();
  });
});

describe("a kit order", () => {
  const kit = { ...feeRow, title: "Kit order · Autumn", kind: "pick", amount_pence: null, signup_by: "2099-12-11" };
  const items = { data: [{ id: "aio", name: "All-in-one (AIO)", price_pence: 4800, sizes: ["S", "M", "L"] }, { id: "hoodie", name: "Club hoodie", price_pence: 3200, sizes: [] }], error: null };

  it("picksSizesAndHowManyWithATotalThenOrders", async () => {
    const fake = fakeClient(feeTables([kit], [], { fee_items: items, fee_orders: { data: [], error: null } }), { save_fee_order: { data: 4800, error: null } });
    client = fake.client;
    at("/fee/f1", "/fee/:feeId", <FeePage />);
    const size = await screen.findByLabelText("Size of All-in-one (AIO)");
    expect(screen.getByRole("button", { name: "Order" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Order" }));
    fireEvent.change(size, { target: { value: "M" } });
    expect(screen.getByText("Total").nextSibling).toHaveTextContent("£48");
    expect(screen.getByText("You can change your order until it closes on Fri 11 Dec.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Order" }));
    await waitFor(() => expect(fake.rpc).toHaveBeenCalledWith("save_fee_order", { p_fee: "f1", p_lines: [{ item_id: "aio", size: "M", quantity: 1 }] }));
  });

  it("refusesAQuantityWithoutASize", async () => {
    client = fakeClient(feeTables([kit], [], { fee_items: items, fee_orders: { data: [], error: null } })).client;
    at("/fee/f1", "/fee/:feeId", <FeePage />);
    fireEvent.change(await screen.findByLabelText("How many All-in-one (AIO)"), { target: { value: "2" } });
    fireEvent.click(screen.getByRole("button", { name: "Order" }));
    expect(await screen.findByText("Choose a size for All-in-one (AIO).")).toBeInTheDocument();
  });

  it("isFixedOnceItHasClosed", async () => {
    client = fakeClient(feeTables([{ ...kit, signup_by: "2000-01-01" }], [{ fee_id: "f1", status: "owed", amount_due_pence: 4800, amount_paid_pence: 0 }], {
      fee_items: items, fee_orders: { data: [{ item_id: "aio", size: "M", quantity: 1 }], error: null },
    })).client;
    at("/fee/f1", "/fee/:feeId", <FeePage />);
    expect(await screen.findByText("The order has closed, so your order is fixed.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Order/ })).toBeNull();
    expect(screen.getByText("All-in-one (AIO) · M")).toBeInTheDocument();
  });
});

describe("my safety details", () => {
  beforeEach(() => {
    client = fakeClient({ profiles: me }, {
      safety_details: { data: [{ user_id: "u1", emergency_name: "Mum", emergency_phone: "07700", medical_notes: "Asthma", br_number: null, swim_test_on: "2026-10-01", car_driver: false }], error: null },
      save_my_safety: { data: null, error: null },
    }).client;
  });

  it("saysWhoCanSeeMedicalNotesAndSavesOnlyWhatChanged", async () => {
    at("/safety", "/safety", <SafetyPage />);
    const notes = await screen.findByLabelText("Medical notes");
    expect(notes).toHaveValue("Asthma");
    expect(screen.getByText(/Only your coaches and your club’s safety officer can read these/)).toBeInTheDocument();
    expect(screen.getByText("Thu 1 Oct")).toBeInTheDocument();
    expect(screen.getByText("Not done")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("British Rowing no."), { target: { value: "ab12" } });
    fireEvent.click(screen.getByLabelText("I can drive a car to races"));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(client.rpc).toHaveBeenCalledWith("save_my_safety", { p_details: { br_number: "AB12", car_driver: true } }));
  });
});

describe("report damage", () => {
  it("picksABoatSaysWhatIsWrongAndReports", async () => {
    const fake = fakeClient({ profiles: me, fleet_items: { data: [{ id: "b1", kind: "boat", name: "Wensum", boat_type: "8+", condition: "ok" }, { id: "o1", kind: "oars", name: "Sweep oars · blue", condition: "ok" }], error: null } },
      { report_damage: { data: "r1", error: null } });
    client = fake.client;
    at("/report-damage", "/report-damage", <ReportDamagePage />);
    fireEvent.change(await screen.findByLabelText("Boat or oars"), { target: { value: "b1" } });
    expect(screen.getByRole("button", { name: "Report damage" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("What’s wrong"), { target: { value: "Bow rigger loose" } });
    fireEvent.click(screen.getByRole("button", { name: "Report damage" }));
    await waitFor(() => expect(fake.rpc).toHaveBeenCalledWith("report_damage", { p_item: "b1", p_what: "Bow rigger loose", p_photo_path: null, p_practice: null }));
    expect(await screen.findByText("Reported: Wensum. Your coaches can see it now.")).toBeInTheDocument();
  });

  it("saysSoWhenTheClubHasNoBoatsYet", async () => {
    client = fakeClient({ profiles: me }).client;
    at("/report-damage", "/report-damage", <ReportDamagePage />);
    expect(await screen.findByText(/hasn’t added its boats/)).toBeInTheDocument();
  });
});

describe("a race", () => {
  const event = { data: [{ id: "e1", name: "Head of the Cam", kind: "race", first_day: "2099-01-23", last_day: "2099-01-23", place: "Cambridge", entry_fee_pence: 1200, travel_published_at: "2099-01-01T00:00:00Z" }], error: null };
  it("showsTheSeatICanDriveAndBeforeYouRace", async () => {
    const fake = fakeClient({
      profiles: { data: [{ club_id: "c1", category: "senior", is_rower: true, id: "ann", display_name: "Ann Lee" }], error: null },
      club_events: event,
      water_sessions: { data: [{ id: "s1" }], error: null },
      session_boats: { data: [{ id: "b1", name: "W8+", session_boat_seats: [{ seat: 3, user_id: "u1" }] }], error: null },
      race_vehicles: { data: [{ id: "v1", kind: "car", label: null, driver_id: "ann", leaves_at: "06:15:00", leaves_from: "Uni Village" }], error: null },
      race_seats: { data: [{ vehicle_id: "v1", user_id: "u1" }], error: null },
      race_drivers: { data: null, error: null },
      fees: { data: [{ ...feeRow, id: "rf", title: "Head of the Cam entry", audience: "people", amount_pence: 1200, race_event_id: "e1" }], error: null },
      fee_members: { data: [{ fee_id: "rf", status: "owed", amount_due_pence: 1200, amount_paid_pence: 0 }], error: null },
      fee_squads: { data: [], error: null }, fee_people: { data: [{ fee_id: "rf" }], error: null }, squad_members: { data: [], error: null },
      club_safety_rules: { data: [], error: null },
      fleet_items: { data: [{ id: "b1", kind: "boat", name: "Yare" }], error: null },
    }, {
      safety_details: { data: [{ user_id: "u1", br_number: null }], error: null },
      race_driver_answer: { data: null, error: null },
    });
    client = fake.client;
    at("/race/e1", "/race/:eventId", <RacePage />);
    expect(await screen.findByRole("heading", { name: "Head of the Cam" })).toBeInTheDocument();
    expect(screen.getByText(/You’re in the W8\+/)).toBeInTheDocument();
    expect(screen.getByText("Ann’s car")).toBeInTheDocument();
    expect(screen.getByText("Leaves Uni Village 06:15")).toBeInTheDocument();
    expect(screen.getByText("Entry fee · £12")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /British Rowing no\./ })).toHaveTextContent("Add");
    expect(screen.getByRole("link", { name: /Report damage to a boat/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Car" }));
    await waitFor(() => expect(fake.rpc).toHaveBeenCalledWith("race_driver_answer", { p_event: "e1", p_drives: "car", p_seats: 4 }));
    expect(await screen.findByLabelText("Seats, counting you")).toHaveValue("4");
  });

  it("beforeTravelIsPublished", async () => {
    client = fakeClient({ profiles: me, club_events: { data: [{ ...event.data[0], travel_published_at: null }], error: null }, race_drivers: { data: null, error: null } }).client;
    at("/race/e1", "/race/:eventId", <RacePage />);
    expect(await screen.findByText(/Travel isn’t out yet/)).toBeInTheDocument();
  });
});

describe("your club", () => {
  it("listsTheOfficersAndDocuments", async () => {
    client = fakeClient({
      profiles: { data: [{ club_id: "c1", category: "novice", is_rower: true, id: "k1", display_name: "Kim Lee" }], error: null },
      club_committee: { data: [{ id: "r1", title: "Welfare officer", user_id: "k1", shown_to_rowers: true }], error: null },
      club_documents: { data: [{ id: "d1", title: "Club rules", kind: "link", url: "https://example.org/rules" }, { id: "d2", title: "How to pay the club", kind: "text", body: "Bank transfer." }], error: null },
    }).client;
    at("/club", "/club", <ClubPage />);
    expect(await screen.findByText("Welfare officer")).toBeInTheDocument();
    expect(screen.getByText("Kim Lee")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Club rules/ })).toHaveAttribute("href", "https://example.org/rules");
    fireEvent.click(screen.getByRole("button", { name: /How to pay the club/ }));
    expect(screen.getByText("Bank transfer.")).toBeInTheDocument();
  });
});
