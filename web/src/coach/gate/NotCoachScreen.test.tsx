import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { vi } from "vitest";
import { NotCoachScreen } from "./NotCoachScreen";

const rpc = vi.fn();
vi.mock("../../lib/supabase", () => ({
  getSupabase: () => ({
    auth: { getSession: () => Promise.resolve({ data: { session: { user: { id: "me-1" } } }, error: null }) },
    rpc: (...a: unknown[]) => rpc(...a),
  }),
}));

test("askOwnerShowsGoButton", () => {
  render(<NotCoachScreen canMakeMeCoach={false} onDone={() => {}} />);
  expect(screen.getByText("The coach pages are for your club’s coaches.")).toBeInTheDocument();
  expect(screen.getByText("Ask your club’s owner to make you a coach.")).toBeInTheDocument();
  expect(screen.getByRole("link")).toHaveAttribute("href", "/go/");
  expect(screen.queryByRole("button", { name: "Make me a coach" })).not.toBeInTheDocument();
});

test("makeMeCoachCallsRpc", async () => {
  rpc.mockResolvedValue({ error: null });
  const onDone = vi.fn();
  render(<NotCoachScreen canMakeMeCoach onDone={onDone} />);
  fireEvent.click(screen.getByRole("button", { name: "Make me a coach" }));
  await waitFor(() => expect(onDone).toHaveBeenCalled());
  expect(rpc).toHaveBeenCalledWith("set_club_coach", { p_user: "me-1", p_on: true });
});

test("makeMeCoachShowsDatabaseError", async () => {
  rpc.mockResolvedValue({ error: { message: "Only the owner and co-owners can make someone a coach." } });
  render(<NotCoachScreen canMakeMeCoach onDone={() => {}} />);
  fireEvent.click(screen.getByRole("button", { name: "Make me a coach" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Only the owner and co-owners");
});

test("anAdminWhoIsNotACoachCanOpenPaymentsAndClub", () => {
  const onOpen = vi.fn();
  render(<NotCoachScreen canMakeMeCoach={false} onDone={() => {}} staff="admin" onOpenStaff={onOpen} />);
  expect(screen.getByText(/As an admin you can still use Payments and Club\./)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Open Payments and Club" }));
  expect(onOpen).toHaveBeenCalled();
});

test("theSafetyOfficerCanOpenClub", () => {
  render(<NotCoachScreen canMakeMeCoach={false} onDone={() => {}} staff="safety" onOpenStaff={() => {}} />);
  expect(screen.getByRole("button", { name: "Open Club and Safety" })).toBeInTheDocument();
});
