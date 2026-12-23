const newcomer = (page) => ({ signedIn: true, changes: { profiles: [{ id: "00000000-0000-4000-8000-000000000001", display_name: "Test Rower", username: "test.rower", club_id: null, category: "novice", onboarded_at: null }] }, ...page });
export const shots = {
  "sign-in": { signedIn: false },
  "sign-up": { signedIn: false, go: (page) => page.getByRole("button", { name: "New here? Create an account" }).click().then(() => page.getByPlaceholder("Display name").fill("Zoë Okafor-Reid")) },
  club: newcomer({ go: (page) => page.getByRole("radio", { name: /Example Boat Club/ }).click() }),
  about: newcomer({ go: (page) => page.getByRole("button", { name: "I’m not in a club" }).click() }),
  feed: { height: 1900 },
  "feed-light": { height: 1900, light: true },
  "feed-empty": { changes: { sessions: [], announcements: [] } },
  post: { path: "/post/00000000-0000-4000-8000-000000000201", height: 1500 },
  "post-mine": { path: "/post/00000000-0000-4000-8000-000000000202", height: 1500 },
  "post-menu": { path: "/post/00000000-0000-4000-8000-000000000202", go: (page) => page.getByRole("button", { name: "More options" }).click() },
  comments: { path: "/post/00000000-0000-4000-8000-000000000201/comments" },
};
