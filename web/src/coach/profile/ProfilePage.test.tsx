import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { VersionProvider } from "../version/VersionContext";
import { ProfilePage } from "./ProfilePage";

const client = { tag: "client" } as never;
vi.mock("../../lib/supabase", () => ({ getSupabase: () => client }));
const svc = vi.hoisted(() => ({ loadMyProfile: vi.fn(), avatarUrl: vi.fn(), saveDisplayName: vi.fn(), setAvatar: vi.fn(), removeAvatar: vi.fn() }));
vi.mock("./profileService", () => svc);
const image = vi.hoisted(() => ({ prepareAvatar: vi.fn() }));
vi.mock("./avatarImage", () => image);
const account = vi.hoisted(() => ({ signOut: vi.fn() }));
vi.mock("../../account/accountService", () => account);
const setup = vi.hoisted(() => ({ deleteMyAccount: vi.fn(), setUsername: vi.fn(), usernameAvailable: vi.fn() }));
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
  setup.setUsername.mockImplementation((_c: unknown, u: string) => Promise.resolve(u.trim().toLowerCase().replace(/^@/, "")));
  setup.usernameAvailable.mockResolvedValue(true);
});

function mount(props: Parameters<typeof ProfilePage>[0] = {}) {
  const router = createMemoryRouter([{ path: "/profile", element: <ProfilePage {...props} /> }, { path: "/elsewhere", element: <p>Elsewhere</p> }], { initialEntries: ["/profile"] });
  render(<RouterProvider router={router} />);
  return router;
}

async function open(onSignedOut = vi.fn()) {
  mount({ clubName: "Tyne RC", onSignedOut });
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
    mount();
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
    fireEvent.click(screen.getByRole("button", { name: "Log out" }));
    await waitFor(() => expect(onSignedOut).toHaveBeenCalled());
    expect(account.signOut).toHaveBeenCalledWith(client);
  });

  it("logOutFailureShowsTheError", async () => {
    account.signOut.mockRejectedValue(new Error("offline"));
    const onSignedOut = await open();
    fireEvent.click(screen.getByRole("button", { name: "Log out" }));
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

describe("ProfilePage username and leaving", () => {
  it("usernameIsEditedWithTheIphonesRules", async () => {
    await open();
    const box = screen.getByLabelText("Username");
    expect(box).toHaveValue("sam");
    fireEvent.change(box, { target: { value: "ab" } });
    expect(screen.getByText("A username needs at least 3 characters.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    fireEvent.change(box, { target: { value: "Sam Row" } });
    expect(screen.getByText("Use only letters, numbers, full stops and underscores.")).toBeInTheDocument();
    fireEvent.change(box, { target: { value: "@Sam.Rows" } });
    expect(await screen.findByText("@sam.rows is free.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(setup.setUsername).toHaveBeenCalledWith(client, "@Sam.Rows"));
    await waitFor(() => expect(box).toHaveValue("sam.rows"));
    expect(svc.saveDisplayName).not.toHaveBeenCalled();
  });

  it("aTakenUsernameCannotBeSaved", async () => {
    setup.usernameAvailable.mockResolvedValue(false);
    await open();
    fireEvent.change(screen.getByLabelText("Username"), { target: { value: "taken1" } });
    expect(await screen.findByText("That username is taken. Try another.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  });

  it("aLateAvailabilityAnswerForOlderTextIsDropped", async () => {
    let resolveFirst: (v: boolean) => void = () => undefined;
    setup.usernameAvailable.mockImplementationOnce(() => new Promise<boolean>((r) => { resolveFirst = r; }));
    await open();
    const box = screen.getByLabelText("Username");
    fireEvent.change(box, { target: { value: "first1" } });
    await waitFor(() => expect(setup.usernameAvailable).toHaveBeenCalledTimes(1));
    fireEvent.change(box, { target: { value: "second1" } });
    resolveFirst(false);
    expect(await screen.findByText("@second1 is free.")).toBeInTheDocument();
  });

  it("theDatabasesUsernameErrorShowsAsItComes", async () => {
    setup.setUsername.mockRejectedValue(new Error("That username is taken."));
    await open();
    fireEvent.change(screen.getByLabelText("Username"), { target: { value: "newone" } });
    await screen.findByText("@newone is free.");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("That username is taken.");
  });

  it("leavingWithUnsavedChangesAsks", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const router = mount();
    await screen.findByLabelText("Name");
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Changed" } });
    await router.navigate("/elsewhere");
    await waitFor(() => expect(confirm).toHaveBeenCalledWith("Leave without saving?"));
    expect(router.state.location.pathname).toBe("/profile");
    confirm.mockReturnValue(true);
    await router.navigate("/elsewhere");
    await waitFor(() => expect(router.state.location.pathname).toBe("/elsewhere"));
    confirm.mockRestore();
  });

  it("longNamesAreNotCut", async () => {
    await open();
    expect(screen.getByLabelText("Name")).not.toHaveAttribute("maxlength");
  });
});

describe("ProfilePage in the new version", () => {
  async function openIn(version: "old" | "new") {
    localStorage.setItem("rp.coach.version", version);
    const router = createMemoryRouter([{ path: "/profile", element: <VersionProvider><ProfilePage clubName="Tyne RC" /></VersionProvider> }], { initialEntries: ["/profile"] });
    render(<RouterProvider router={router} />);
    await screen.findByLabelText("Name");
  }
  afterEach(() => localStorage.clear());

  it("pageHasOnePrimaryAction: Save", async () => {
    await openIn("new");
    const primary = document.querySelectorAll(".d-primary");
    expect(primary).toHaveLength(1);
    expect(primary[0]).toBe(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByRole("button", { name: "Change photo" })).not.toHaveClass("d-primary");
  });

  it("aDisabledSaveIsTheDimmedPrimary", async () => {
    await openIn("new");
    // Nothing changed yet: Save is the page's filled action, disabled, so the dense CSS dims it (.d-primary:disabled).
    const save = screen.getByRole("button", { name: "Save" });
    expect(save).toHaveClass("d-primary");
    expect(save).toBeDisabled();
    expect(save.matches(".d-primary:disabled")).toBe(true);
  });

  it("theOldVersionHasNoPrimaryAction", async () => {
    await openIn("old");
    expect(document.querySelectorAll(".d-primary")).toHaveLength(0);
  });
});
