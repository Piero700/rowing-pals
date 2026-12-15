import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { vi } from "vitest";
import { CreateClubScreen } from "./CreateClubScreen";

const rpc = vi.fn();
vi.mock("../../lib/supabase", () => ({
  getSupabase: () => ({
    auth: { getSession: () => Promise.resolve({ data: { session: { user: { id: "me-1" } } }, error: null }) },
    rpc: (...a: unknown[]) => rpc(...a),
  }),
}));

let free = true;
beforeEach(() => {
  rpc.mockReset();
  free = true;
  rpc.mockImplementation((fn: string) => {
    if (fn === "club_name_is_free") return Promise.resolve({ data: free, error: null });
    if (fn === "create_club") return Promise.resolve({ data: "club-1", error: null });
    return Promise.resolve({ data: null, error: null });
  });
});

const fill = () => {
  fireEvent.change(screen.getByLabelText("Club name"), { target: { value: "  Tyne   RC " } });
  fireEvent.change(screen.getByLabelText("Who can join"), { target: { value: "approval" } });
};
const create = () => fireEvent.click(screen.getByRole("button", { name: "Create" }));

test("createsThenMakesCoach", async () => {
  const onDone = vi.fn();
  render(<CreateClubScreen onDone={onDone} onCancel={() => {}} />);
  fill();
  create();
  await waitFor(() => expect(onDone).toHaveBeenCalled());
  expect(rpc).toHaveBeenCalledWith("create_club", {
    p_name: "Tyne RC", p_description: "", p_location: "", p_policy: "approval", p_focus: "All rowing",
  });
  expect(rpc).toHaveBeenCalledWith("set_club_coach", { p_user: "me-1", p_on: true });
});

test("untickedDoesNotMakeCoach", async () => {
  const onDone = vi.fn();
  render(<CreateClubScreen onDone={onDone} onCancel={() => {}} />);
  fill();
  fireEvent.click(screen.getByLabelText("I coach this club"));
  create();
  await waitFor(() => expect(onDone).toHaveBeenCalled());
  expect(rpc).toHaveBeenCalledWith("create_club", expect.anything());
  expect(rpc).not.toHaveBeenCalledWith("set_club_coach", expect.anything());
});

test("takenNameShowsMessage", async () => {
  free = false;
  render(<CreateClubScreen onDone={() => {}} onCancel={() => {}} />);
  fill();
  expect(await screen.findByRole("alert")).toHaveTextContent("There’s already a club called Tyne RC.");
  expect(screen.getByRole("button", { name: "Create" })).toBeDisabled();
});

test("databaseErrorShownAndNotDone", async () => {
  rpc.mockImplementation((fn: string) =>
    fn === "create_club" ? Promise.resolve({ data: null, error: { message: "Hand over your club first." } }) : Promise.resolve({ data: true, error: null }),
  );
  const onDone = vi.fn();
  render(<CreateClubScreen onDone={onDone} onCancel={() => {}} />);
  fill();
  create();
  expect(await screen.findByRole("alert")).toHaveTextContent("Hand over your club first.");
  expect(onDone).not.toHaveBeenCalled();
});

test("coachStepFailingStillMovesOnWithoutCreatingTwice", async () => {
  rpc.mockImplementation((fn: string) => {
    if (fn === "create_club") return Promise.resolve({ data: "club-1", error: null });
    if (fn === "set_club_coach") return Promise.resolve({ data: null, error: { message: "nope" } });
    return Promise.resolve({ data: true, error: null });
  });
  const onDone = vi.fn();
  render(<CreateClubScreen onDone={onDone} onCancel={() => {}} />);
  fill();
  create();
  await waitFor(() => expect(onDone).toHaveBeenCalled());
  expect(rpc.mock.calls.filter((c) => c[0] === "create_club")).toHaveLength(1);
});

test("policyNoteFollowsTheChoice", () => {
  render(<CreateClubScreen onDone={() => {}} onCancel={() => {}} />);
  expect(screen.getByText("Rowers ask to join; admins, co-owners and the owner accept or decline.")).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Who can join"), { target: { value: "invite" } });
  expect(screen.getByText("Only rowers you invite, or who have the club’s code, can join.")).toBeInTheDocument();
});
