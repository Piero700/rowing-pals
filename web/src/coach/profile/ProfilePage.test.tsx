import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ProfilePage } from "./ProfilePage";

const client = { tag: "client" } as never;
vi.mock("../../lib/supabase", () => ({ getSupabase: () => client }));
const svc = vi.hoisted(() => ({ loadMyProfile: vi.fn(), avatarUrl: vi.fn(), saveDisplayName: vi.fn(), setAvatar: vi.fn(), removeAvatar: vi.fn() }));
vi.mock("./profileService", () => svc);
const image = vi.hoisted(() => ({ prepareAvatar: vi.fn() }));
vi.mock("./avatarImage", () => image);
const account = vi.hoisted(() => ({ signOut: vi.fn() }));
vi.mock("../../account/accountService", () => account);
const setup = vi.hoisted(() => ({ deleteMyAccount: vi.fn() }));
vi.mock("../../setup/setupService", () => setup);

const me = { id: "u-1", displayName: "Sam Coach", username: "sam", avatarPath: null as string | null };

beforeEach(() => {
  vi.clearAllMocks();
  svc.loadMyProfile.mockResolvedValue(me);
  svc.avatarUrl.mockResolvedValue(null);
  svc.saveDisplayName.mockResolvedValue(undefined);
  svc.setAvatar.mockResolvedValue("u-1/avatar-1.jpg");
  svc.removeAvatar.mockResolvedValue(undefined);
  image.prepareAvatar.mockResolvedValue(new Blob(["x"], { type: "image/jpeg" }));
  account.signOut.mockResolvedValue(undefined);
  setup.deleteMyAccount.mockResolvedValue(undefined);
});

async function open(onSignedOut = vi.fn()) {
  render(<ProfilePage clubName="Tyne RC" onSignedOut={onSignedOut} />);
  await screen.findByLabelText("Name");
  return onSignedOut;
}

describe("ProfilePage", () => {
  it("editNameAndPhoto", async () => {
    await open();
    expect(screen.getByText("Coach · Tyne RC")).toBeInTheDocument();
    const save = screen.getByRole("button", { name: "Save" });
    expect(save).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "  Sam Rower  " } });
    fireEvent.click(save);
    await waitFor(() => expect(svc.saveDisplayName).toHaveBeenCalledWith(client, "u-1", "Sam Rower"));
    await waitFor(() => expect(screen.getByRole("button", { name: "Save" })).toBeDisabled());

    svc.avatarUrl.mockResolvedValue("https://signed/photo.jpg");
    const file = new File(["x"], "me.jpg", { type: "image/jpeg" });
    fireEvent.change(screen.getByLabelText("Choose a profile picture"), { target: { files: [file] } });
    await waitFor(() => expect(svc.setAvatar).toHaveBeenCalled());
    expect(image.prepareAvatar).toHaveBeenCalledWith(file);
    expect(svc.setAvatar.mock.calls[0][1]).toEqual({ id: "u-1", displayName: "Sam Rower", username: "sam", avatarPath: null });
    expect(await screen.findByRole("img", { name: "Your profile picture" })).toHaveAttribute("src", "https://signed/photo.jpg");

    fireEvent.click(screen.getByRole("button", { name: "Remove photo" }));
    await waitFor(() => expect(svc.removeAvatar).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByRole("img", { name: "Your profile picture" })).toBeNull());
  });

  it("emptyNameCannotBeSaved", async () => {
    await open();
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "   " } });
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  });

  it("databaseErrorsShowUnderTheControl", async () => {
    svc.saveDisplayName.mockRejectedValue(new Error("Nothing was saved."));
    await open();
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "New" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Nothing was saved.");
    expect(screen.getByLabelText("Name")).toHaveValue("New");

    image.prepareAvatar.mockRejectedValue(new Error("That photo is too big. Choose one under 20 MB."));
    fireEvent.change(screen.getByLabelText("Choose a profile picture"), { target: { files: [new File(["x"], "a.jpg", { type: "image/jpeg" })] } });
    expect(await screen.findByText("That photo is too big. Choose one under 20 MB.")).toBeInTheDocument();
    expect(svc.setAvatar).not.toHaveBeenCalled();
  });

  it("failedLoadOffersTryAgain", async () => {
    svc.loadMyProfile.mockRejectedValueOnce(new Error("offline"));
    render(<ProfilePage />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t load your profile. offline");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByLabelText("Name")).toHaveValue("Sam Coach");
  });

  it("helperTextIsNotOnThePage", async () => {
    // Helper text (decision 98) is stored on the iPhone only (@AppStorage), so there is nothing shared to switch here.
    await open();
    expect(screen.queryByText(/helper text/i)).toBeNull();
  });

  it("signOut", async () => {
    const onSignedOut = await open();
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    await waitFor(() => expect(onSignedOut).toHaveBeenCalled());
    expect(account.signOut).toHaveBeenCalledWith(client);
  });

  it("signOutFailureShowsTheError", async () => {
    account.signOut.mockRejectedValue(new Error("offline"));
    const onSignedOut = await open();
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("offline");
    expect(onSignedOut).not.toHaveBeenCalled();
  });

  it("deleteAccountUsesFunction", async () => {
    const onSignedOut = await open();
    fireEvent.click(screen.getByRole("button", { name: "Delete account" }));
    expect(screen.getByRole("alertdialog", { name: "Delete your account?" })).toHaveTextContent("This permanently deletes your account and everything you’ve posted. This can’t be undone.");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(setup.deleteMyAccount).not.toHaveBeenCalled();
    expect(screen.queryByRole("alertdialog")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Delete account" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(onSignedOut).toHaveBeenCalled());
    expect(setup.deleteMyAccount).toHaveBeenCalledWith(client);
  });

  it("deleteFailureKeepsTheDialogOpen", async () => {
    setup.deleteMyAccount.mockRejectedValue(new Error("Couldn’t reach the server."));
    const onSignedOut = await open();
    fireEvent.click(screen.getByRole("button", { name: "Delete account" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t reach the server.");
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    expect(onSignedOut).not.toHaveBeenCalled();
  });
});
