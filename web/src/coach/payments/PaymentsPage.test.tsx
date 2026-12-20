import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PaymentsPage } from "./PaymentsPage";
import { fee, member, payData, person } from "./payFixtures";
import type { PaymentsData } from "./feeTypes";

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({ tag: "client" }) }));
const svc = vi.hoisted(() => ({
  loadPayments: vi.fn(), loadPaymentsAccess: vi.fn(), saveFee: vi.fn(), closeFee: vi.fn(), reopenFee: vi.fn(), setFeeMember: vi.fn(),
  addFeePeople: vi.fn(), remindFee: vi.fn(), deleteFee: vi.fn(),
}));
vi.mock("./feeService", () => svc);

const NOW = new Date(2026, 11, 18, 12, 0);
const people = [person("me", "Jo Treasurer"), person("eve", "Eve Elm"), person("ben", "Ben Burr"), person("fay", "Fay Fox"), person("cal", "Cal Cole"),
  person("ann", "Ann Ash", { squadIds: ["s1"] }), person("coach", "Kim Coach", { isRower: false })];
const squads = [{ id: "s1", name: "Senior women", memberIds: ["ann"] }];
const membership = fee({
  id: "mem", howToPay: "Pay by bank transfer, reference your name + SUBS", canPayInParts: true,
  members: [
    member("eve", { status: "says_paid", saysPaidAt: "2026-12-16T12:00:00Z", saysPaidHow: "Bank transfer" }),
    member("fay", { status: "part_paid", paidPence: 6000, paidOn: "2026-12-05", method: "Bank transfer" }),
    member("cal", { remindedAt: "2026-12-14T09:00:00Z" }),
    member("ann", { status: "paid", paidPence: 12000, paidOn: "2026-10-06", method: "Bank transfer" }),
  ],
});
const winterball = fee({ id: "ball", title: "Winterball ticket", kind: "signup", amountPence: 4500, dueOn: "2027-01-08", signupBy: "2027-01-01", places: 40,
  members: [member("ben", { status: "paid", duePence: 4500, paidPence: 4500 }), member("cal", { status: "declined", duePence: 0 })] });
const settled = fee({ id: "old", title: "Erg hire", dueOn: "2026-11-01", members: [member("ben", { status: "paid", paidPence: 12000 })], createdAt: "2026-09-01T00:00:00Z" });
const kit = fee({
  id: "kit", title: "Kit order · Autumn", kind: "pick", amountPence: null, dueOn: "2026-12-30", signupBy: "2026-12-11",
  items: [{ id: "aio", name: "All-in-one (AIO)", pricePence: 4800, sizes: ["S", "M"], position: 0 }],
  orders: [{ userId: "eve", itemId: "aio", size: "M", quantity: 2 }, { userId: "ben", itemId: "aio", size: "S", quantity: 1 }],
  members: [member("eve", { duePence: 9600 }), member("ben", { status: "paid", duePence: 4800, paidPence: 4800 })],
});
let data: PaymentsData;

function open(path = "/payments") {
  const router = createMemoryRouter([
    { path: "/payments/*", element: <PaymentsPage clubId="c-1" now={NOW} /> },
    { path: "/", element: <p>This week</p> },
  ], { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  return router;
}

beforeEach(() => {
  for (const f of Object.values(svc)) f.mockReset();
  data = payData([membership, winterball, settled, kit], people, squads);
  svc.loadPaymentsAccess.mockResolvedValue(true);
  svc.loadPayments.mockImplementation(async () => data);
  svc.setFeeMember.mockResolvedValue(undefined);
  svc.remindFee.mockResolvedValue(2);
  svc.saveFee.mockResolvedValue("new-fee");
  svc.closeFee.mockResolvedValue(undefined);
  svc.reopenFee.mockResolvedValue(undefined);
  svc.addFeePeople.mockResolvedValue(1);
});

describe("Payments", () => {
  it("listsWhatIsStillOwed", async () => {
    open();
    const row = (await screen.findByRole("link", { name: "Membership 2026/27" })).closest("tr")!;
    expect(within(row).getByText("1 of 4")).toBeInTheDocument();
    // Eve and Cal owe £120 each, Fay £60 more.
    expect(within(row).getByText("£300")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Still owed 3" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "All paid 1" })).toBeInTheDocument();
    expect(screen.getByText("/ £396 still owed")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Erg hire" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "All paid 1" }));
    expect(await screen.findByRole("link", { name: "Erg hire" })).toBeInTheDocument();
  });

  it("sendsAnyoneWhoIsntAnAdminToThisWeek", async () => {
    svc.loadPaymentsAccess.mockResolvedValue(false);
    open();
    expect(await screen.findByText("This week")).toBeInTheDocument();
    expect(svc.loadPayments).not.toHaveBeenCalled();
  });

  it("staysHiddenBeforeTheMigrationHasRun", async () => {
    svc.loadPayments.mockResolvedValue(null);
    open();
    expect(await screen.findByText("This week")).toBeInTheDocument();
  });

  it("showsEveryoneOnTheChosenFee", async () => {
    open("/payments/mem");
    expect(await screen.findByRole("heading", { name: "Membership 2026/27" })).toBeInTheDocument();
    expect(screen.getByText("£120 each")).toBeInTheDocument();
    expect(screen.getByText("Was due Fri 11 Dec")).toBeInTheDocument();
    expect(screen.getByText("Whole club · 4 people · Pay by bank transfer, reference your name + SUBS")).toBeInTheDocument();
    expect(screen.getByText("£180 of £480 paid")).toBeInTheDocument();
    const eve = screen.getByRole("rowheader", { name: "Eve Elm" }).closest("tr")!;
    expect(within(eve).getByText("● Says they’ve paid")).toBeInTheDocument();
    expect(within(eve).getByText("Wed 16 Dec")).toBeInTheDocument();
    const fay = screen.getByRole("rowheader", { name: "Fay Fox" }).closest("tr")!;
    expect(within(fay).getByText("£60 of £120")).toBeInTheDocument();
    expect(within(screen.getByRole("rowheader", { name: "Cal Cole" }).closest("tr")!).getByText("Reminded Mon")).toBeInTheDocument();
    // What needs the treasurer comes first.
    const names = screen.getAllByRole("rowheader").map((r) => r.textContent);
    expect(names).toEqual(["Eve Elm", "Fay Fox", "Cal Cole", "Ann Ash"]);
  });

  it("confirmsSomeoneWhoSaysTheyvePaid", async () => {
    open("/payments/mem");
    fireEvent.click(await screen.findByRole("button", { name: "Confirm Eve Elm" }));
    await waitFor(() => expect(svc.setFeeMember).toHaveBeenCalledWith(expect.anything(), "mem", "eve", "confirm", undefined));
    await waitFor(() => expect(svc.loadPayments).toHaveBeenCalledTimes(2));
  });

  it("marksPaidWithTheDayHowAndAmount", async () => {
    open("/payments/mem");
    fireEvent.click(await screen.findByRole("button", { name: "Mark Cal Cole paid" }));
    const dialog = screen.getByRole("dialog", { name: "Mark paid · Cal Cole" });
    expect(within(dialog).getByLabelText("Paid on")).toHaveValue("2026-12-18");
    expect(within(dialog).getByLabelText("Amount")).toHaveValue("120");
    fireEvent.change(within(dialog).getByLabelText("How"), { target: { value: "Cash to Jo" } });
    fireEvent.change(within(dialog).getByLabelText("Amount"), { target: { value: "100" } });
    expect(within(dialog).getByText("Less than they owe shows as Part paid.")).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(svc.setFeeMember).toHaveBeenCalledWith(expect.anything(), "mem", "cal", "paid", { amountPence: 10000, paidOn: "2026-12-18", method: "Cash to Jo" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("hasNotYetPartPaidWaivedAndUndoUnderTheMenu", async () => {
    open("/payments/mem");
    fireEvent.click(await screen.findByRole("button", { name: "More for Eve Elm" }));
    const menu = screen.getByRole("menu", { name: "More for Eve Elm" });
    expect(within(menu).getAllByRole("menuitem").map((i) => i.textContent)).toEqual(["Not yet", "Part paid", "Waive", "Undo"]);
    fireEvent.click(within(menu).getByRole("menuitem", { name: "Waive" }));
    await waitFor(() => expect(svc.setFeeMember).toHaveBeenCalledWith(expect.anything(), "mem", "eve", "waived", undefined));
  });

  it("saysAClosedFeeTakesNobodyNew", async () => {
    svc.loadPayments.mockResolvedValue(payData([{ ...membership, closedAt: "2026-12-20T10:00:00Z" }], people, squads));
    open("/payments/mem");
    expect(await screen.findByText(/It’s closed: nobody new is added/)).toBeInTheDocument();
    expect(screen.queryByText(/until you close it/)).not.toBeInTheDocument();
  });

  it("withCanPayInPartsOffThereIsNoPartPaidAndMarkPaidAsksForTheWholeAmount", async () => {
    svc.loadPayments.mockResolvedValue(payData([{ ...membership, canPayInParts: false }], people, squads));
    open("/payments/mem");
    fireEvent.click(await screen.findByRole("button", { name: "More for Eve Elm" }));
    expect(within(screen.getByRole("menu", { name: "More for Eve Elm" })).getAllByRole("menuitem").map((i) => i.textContent)).toEqual(["Not yet", "Waive", "Undo"]);
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "Mark Cal Cole paid" }));
    const dialog = screen.getByRole("dialog", { name: "Mark paid · Cal Cole" });
    fireEvent.change(within(dialog).getByLabelText("Amount"), { target: { value: "100" } });
    expect(within(dialog).getByText("This fee is paid all at once: enter the full £120.")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Save" })).toBeDisabled();
  });

  it("asksBeforeUndoClearsARecordedPayment", async () => {
    const ask = vi.spyOn(window, "confirm").mockReturnValue(false);
    open("/payments/mem");
    fireEvent.click(await screen.findByRole("button", { name: "More for Fay Fox" }));
    fireEvent.click(within(screen.getByRole("menu", { name: "More for Fay Fox" })).getByRole("menuitem", { name: "Undo" }));
    expect(ask).toHaveBeenCalledWith(expect.stringMatching(/^Undo Fay Fox’s payment\? £60 paid on .* by bank transfer will be cleared/));
    expect(svc.setFeeMember).not.toHaveBeenCalled();
    ask.mockRestore();
  });

  it("withTheSquadFilterOnOnlyThePeopleInViewAreReminded", async () => {
    const inSquad = people.map((p) => (p.id === "cal" ? { ...p, squadIds: ["s1"] } : p));
    svc.loadPayments.mockResolvedValue(payData([membership], inSquad, [{ ...squads[0], memberIds: ["ann", "cal"] }]));
    svc.remindFee.mockResolvedValue(1);
    open("/payments/mem?squad=s1");
    // Cal is the only one in the squad who hasn't paid; Fay, outside it, isn't reminded.
    fireEvent.click(await screen.findByRole("button", { name: "Remind the 1" }));
    await waitFor(() => expect(svc.remindFee).toHaveBeenCalledWith(expect.anything(), "mem", ["cal"]));
  });

  it("filtersByStatusFromTheAddress", async () => {
    open("/payments/mem?show=says_paid");
    expect(await screen.findByRole("button", { name: "Says they’ve paid 1" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getAllByRole("rowheader").map((r) => r.textContent)).toEqual(["Eve Elm"]);
    fireEvent.click(screen.getByRole("button", { name: "All 4" }));
    expect(screen.getAllByRole("rowheader")).toHaveLength(4);
    fireEvent.change(screen.getByLabelText("Search people"), { target: { value: "fay" } });
    expect(screen.getAllByRole("rowheader").map((r) => r.textContent)).toEqual(["Fay Fox"]);
  });

  it("remindsThoseWhoHaventPaid", async () => {
    open("/payments/mem");
    // Cal owes all of it and Fay part: Eve says she's paid, so isn't reminded.
    fireEvent.click(await screen.findByRole("button", { name: "Remind the 2" }));
    await waitFor(() => expect(svc.remindFee).toHaveBeenCalledWith(expect.anything(), "mem", null));
  });

  it("listsNotThisTimeOnASignUp", async () => {
    open("/payments/ball");
    expect(await screen.findByText("Sign up by Fri 1 Jan 2027")).toBeInTheDocument();
    expect(screen.getByText(/1 of 40 places taken/)).toBeInTheDocument();
    expect(screen.getByText("Not this time: Cal Cole")).toBeInTheDocument();
  });

  it("addsANewFeeAndSaysWhoIsTold", async () => {
    const router = open("/payments/new");
    expect(await screen.findByRole("heading", { level: 1, name: "New fee" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "New fee" })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("What for"), { target: { value: "Training camp · Easter" } });
    fireEvent.click(screen.getByRole("radio", { name: /Only those who sign up/ }));
    fireEvent.change(screen.getByLabelText("Amount each"), { target: { value: "185" } });
    fireEvent.change(screen.getByLabelText("Places"), { target: { value: "24" } });
    fireEvent.change(screen.getByLabelText("Sign up by"), { target: { value: "2027-01-15" } });
    fireEvent.change(screen.getByLabelText("Pay by"), { target: { value: "2027-01-29" } });
    // Five rowers, not the treasurer nor the coach who doesn't row.
    expect(screen.getByText("5 rowers (whole club) get an alert asking if they want a place")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Senior women" }));
    expect(screen.getByText("1 rower (Senior women) gets an alert asking if they want a place")).toBeInTheDocument();
    data = payData([...data.fees, fee({ id: "new-fee", title: "Training camp · Easter", kind: "signup", amountPence: 18500 })], people, squads);
    fireEvent.click(screen.getByRole("button", { name: "Add fee" }));
    await waitFor(() => expect(svc.saveFee).toHaveBeenCalledWith(expect.anything(), null, expect.objectContaining({
      title: "Training camp · Easter", kind: "signup", amountPence: 18500, places: 24, signupBy: "2027-01-15", dueOn: "2027-01-29", squadIds: ["s1"],
    })));
    await waitFor(() => expect(router.state.location.pathname).toBe("/payments/new-fee"));
  });

  it("editsAFeeButNotWhoPays", async () => {
    open("/payments/mem/edit");
    expect(await screen.findByRole("heading", { level: 1, name: "Edit Membership 2026/27" })).toBeInTheDocument();
    expect(screen.getByLabelText("What for")).toHaveValue("Membership 2026/27");
    expect(screen.getByRole("radio", { name: /Everyone in a group/ })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Amount each"), { target: { value: "130" } });
    expect(screen.getByText("Those who haven’t paid anything will owe £130 · no one is notified")).toBeInTheDocument();
    const ask = vi.spyOn(window, "confirm").mockReturnValue(true);
    fireEvent.click(screen.getByRole("button", { name: "Close fee" }));
    expect(ask).toHaveBeenCalledWith("Close this fee without saving your changes?");
    ask.mockRestore();
    await waitFor(() => expect(svc.closeFee).toHaveBeenCalledWith(expect.anything(), "mem"));
  });

  it("deletesAFeeNobodyHasPaidAfterAsking", async () => {
    svc.deleteFee.mockResolvedValue(undefined);
    svc.loadPayments.mockResolvedValue(payData([fee({ id: "oops", title: "Made by mistake", members: [member("eve"), member("cal", { status: "waived" })] })], people, squads));
    open("/payments/oops/edit");
    fireEvent.click(await screen.findByRole("button", { name: "Delete fee" }));
    const ask = screen.getByRole("dialog", { name: "Delete Made by mistake?" });
    expect(ask).toHaveTextContent("It comes off Payments and everyone’s To do. Nobody has paid it, so no record of money is lost. Nobody is told.");
    fireEvent.click(within(ask).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(svc.deleteFee).toHaveBeenCalledWith(expect.anything(), "oops"));
    await waitFor(() => expect(screen.queryByRole("heading", { level: 1, name: /Edit/ })).not.toBeInTheDocument());
  });

  it("aFeeSomeoneHasPaidCanOnlyBeClosed", async () => {
    open("/payments/mem/edit");
    expect(await screen.findByRole("heading", { level: 1, name: "Edit Membership 2026/27" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete fee" })).not.toBeInTheDocument();
    expect(screen.getByText("Someone has paid it, so it can only be closed.")).toBeInTheDocument();
  });

  it("addsUpAKitOrder", async () => {
    open("/payments/kit?tab=order");
    expect(await screen.findByText("What each person picks")).toBeInTheDocument();
    const total = screen.getByRole("rowheader", { name: "Total" }).closest("tr")!;
    expect(within(total).getByText("£144")).toBeInTheDocument();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    fireEvent.click(screen.getByRole("button", { name: "Copy order" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(expect.stringContaining("All-in-one (AIO)\t£48\t1\t2\t3\t£144")));
    expect(await screen.findByText("Copied. Paste it into an email to the supplier.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "People 2" }));
    expect(await screen.findByText("All-in-one (AIO) M × 2")).toBeInTheDocument();
  });

  it("reopensAClosedFee", async () => {
    data = payData([fee({ ...kit, closedAt: "2026-12-11T18:00:00Z" })], people, squads);
    open("/payments/kit");
    expect(await screen.findByText("Closed Fri 11 Dec")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reopen" }));
    await waitFor(() => expect(svc.reopenFee).toHaveBeenCalledWith(expect.anything(), "kit"));
  });

  it("narrowsToASquad", async () => {
    open("/payments/mem?squad=s1");
    expect(await screen.findByRole("heading", { name: "Membership 2026/27" })).toBeInTheDocument();
    expect(screen.getAllByRole("rowheader").map((r) => r.textContent)).toEqual(["Ann Ash"]);
    expect(screen.getByText("/ £0 still owed")).toBeInTheDocument();
  });
});
