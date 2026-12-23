import path from "node:path";
import { ID, people, posts } from "./server.mjs";

const sample = (name) => path.resolve(import.meta.dirname, "../../../docs/ocr-samples", name);
/** Words a monitor could show, one list per photo in the order they're read: [text, centre x, centre y]. */
const table = (title, rows) => [["View Detail", 0.35, 0.2], [title, 0.3, 0.25], ["time", 0.3, 0.32], ["meter", 0.42, 0.32], ["/500m", 0.55, 0.32], ["s/m", 0.66, 0.32],
  ...rows.flatMap((row, i) => row.map((text, j) => [text, [0.3, 0.42, 0.55, 0.66][j], 0.37 + i * 0.035]))];
const twoK = table("2000m", [["7:02.4", "2000", "1:45.6", "31"], ["1:46.0", "500", "1:46.0", "30"], ["1:46.4", "1000", "1:46.4", "30"], ["1:46.1", "1500", "1:46.1", "31"], ["1:43.9", "2000", "1:43.9", "34"]]);
const reps = table("4x500m/2:00r", [["6:59.0", "2000", "1:44.7", "29"], ["1:45.0", "500", "1:45.0", "28"], ["1:44.2", "500", "1:44.2", "28"], ["1:45.8", "500", "1:45.8", "29"], ["1:44.0", "500", "1:44.0", "30"]]);
const reads = (...photos) => (page) => page.addInitScript((all) => {
  let next = 0;
  globalThis.previewReader = { readText: async (_, region) => {
    if (region) throw new Error("no closer look");
    const words = all[next++] ?? [];
    return { photoHeight: 1600, words: words.map(([text, x, y]) => ({ text, confidence: 1, x: x - 0.03, y: 1 - y - 0.01, width: 0.06, height: 0.02 })) };
  } };
}, photos);
const choose = async (page, ...names) => {
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Choose from library" }).click();
  await (await chooser).setFiles(names.map(sample));
  await page.getByText("Review session").waitFor();
  await page.waitForTimeout(2500);
};
const newcomer = (page) => ({ signedIn: true, changes: { profiles: [{ id: "00000000-0000-4000-8000-000000000001", display_name: "Test Rower", username: "test.rower", club_id: null, category: "novice", onboarded_at: null }] }, ...page });
/** The signed-in rower with another role, and an admin who coaches. */
const as = (role, more = {}) => ({ profiles: people.map((person, i) => (i === 0 ? { ...person, club_role: role, ...more } : i === 1 ? { ...person, club_role: "admin", is_coach: true, club_joined_at: "2025-10-02T10:00:00Z" } : person)) });
const asking = { club_join_requests: [{ club_id: ID(100), user_id: ID(5), status: "pending", profiles: people[4] }], club_invites: [{ club_id: ID(100), user_id: ID(4), status: "pending", invitee: people[3] }, { club_id: ID(100), user_id: ID(5), status: "declined", invitee: people[4] }] };
const clubless = { profiles: people.map((person, i) => (i === 0 ? { ...person, club_id: null, clubs: null } : person)), club_join_requests: [{ user_id: ID(1), status: "pending", clubs: { id: ID(101), name: "Riverside Rowing Club" } }], club_invites: [{ user_id: ID(1), status: "pending", clubs: { id: ID(100), name: "Example Boat Club", is_verified: true } }] };
const madeForMe = { sessions: posts.map((post) => (post.id === ID(202) ? { ...post, posted_by: ID(3), poster: { display_name: "Ben Sample" }, is_ranked: true, segments: [post.segments[1]] } : post)) };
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
  "post-for-you": { path: "/post/00000000-0000-4000-8000-000000000202", height: 1500, changes: madeForMe },
  "edit-post": { path: "/post/00000000-0000-4000-8000-000000000202/edit", height: 3300 },
  "edit-leave": { path: "/post/00000000-0000-4000-8000-000000000202/edit", go: async (page) => { await page.getByLabel("Caption").fill("Better than last week."); await page.getByRole("button", { name: "Back" }).click(); } },
  "edit-saved": { path: "/post/00000000-0000-4000-8000-000000000202/edit", rpc: { edit_session: [] }, go: async (page) => {
    page.on("request", (r) => r.method() === "POST" && r.url().includes("edit_session") && console.log(r.postData()));
    await page.getByLabel("Caption").fill("Better than last week.");
    await page.getByRole("button", { name: "Save post" }).click();
    await page.waitForTimeout(1500);
  } },
  splits: { path: "/post/00000000-0000-4000-8000-000000000202/splits", height: 1500, light: true, changes: madeForMe, go: async (page) => { await page.getByLabel("Rep 2, metres").fill(""); } },
  comments: { path: "/post/00000000-0000-4000-8000-000000000201/comments" },
  volume: { path: "/rankings" },
  "volume-light": { path: "/rankings", light: true },
  filters: { path: "/rankings", go: (page) => page.getByRole("button", { name: /^Filters/ }).click() },
  tests: { path: "/rankings", go: (page) => page.getByRole("tab", { name: "Test results" }).click() },
  challenges: { path: "/rankings", go: (page) => page.getByRole("tab", { name: "Challenges" }).click() },
  "test-board": { path: "/test/2k" },
  challenge: { path: "/challenge/00000000-0000-4000-8000-000000000301" },
  "challenge-squads": { path: "/challenge/00000000-0000-4000-8000-000000000302" },
  "erg-event": { path: "/erg-event/00000000-0000-4000-8000-000000000311" },
  calendar: { path: "/calendar", height: 1700 },
  "calendar-light": { path: "/calendar", height: 1700, light: true },
  "calendar-tomorrow": { path: "/calendar", height: 1500, go: (page) => page.getByRole("button", { name: /Weights/ }).or(page.getByRole("button", { name: /06:00.*17:00/ })).first().click() },
  "calendar-empty": { path: "/calendar", changes: { water_sessions: [] }, rpc: { my_practices: [], my_workouts: [], my_events: [] } },
  practice: { path: "/practice/00000000-0000-4000-8000-000000000603", height: 1100 },
  "practice-plan": { path: "/practice/00000000-0000-4000-8000-000000000604", height: 1200, light: true },
  "practice-past": { path: "/practice/00000000-0000-4000-8000-000000000601", height: 1000 },
  event: { path: "/event/00000000-0000-4000-8000-000000000630" },
  water: { path: "/water/00000000-0000-4000-8000-000000000650", height: 1500 },
  "water-light": { path: "/water/00000000-0000-4000-8000-000000000650", height: 1500, light: true },
  profile: { path: "/profile", height: 2500 },
  "profile-light": { path: "/profile", height: 2500, light: true },
  "profile-pbs": { path: "/profile", go: (page) => page.getByRole("tab", { name: "PBs" }).click() },
  "profile-posts": { path: "/profile", go: (page) => page.getByRole("tab", { name: "Posts" }).click() },
  "profile-explained": { path: "/profile", height: 1500, go: (page) => page.getByRole("button", { name: /How (we got your 2k|predictions)/ }).first().click() },
  "profile-new": { path: "/profile", height: 2300, changes: { daily_totals: [], sessions: [], test_results: [] }, rpc: { current_streak: [] } },
  "pb-history": { path: "/pbs/2k", height: 1700 },
  "pb-history-light": { path: "/pbs/2k", height: 1700, light: true },
  "pb-history-one": { path: "/pbs/5k", height: 1200 },
  rower: { path: "/rower/00000000-0000-4000-8000-000000000002", height: 1000 },
  "rower-private": { path: "/rower/00000000-0000-4000-8000-000000000099", changes: { profiles: [{ id: "00000000-0000-4000-8000-000000000099", display_name: "Eve Private", username: "eve", category: "novice", is_private: true, is_rower: true, clubs: null }, { id: "00000000-0000-4000-8000-000000000001", display_name: "Test Rower", username: "test.rower", club_id: null, category: "novice", onboarded_at: "2025-01-01", clubs: null }] } },
  "people-find": { path: "/people" },
  followers: { path: `/people/followers?id=${ID(1)}`, light: true },
  "follow-requests": { path: "/people/requests" },
  "club-hub": { path: "/club", height: 1100, changes: as("member") },
  "club-none": { path: "/club", changes: clubless },
  "club-find": { path: "/club/find", height: 1000, changes: clubless, go: (page) => page.getByRole("radio", { name: /Example Boat Club/ }).click() },
  "club-create": { path: "/club/create", light: true },
  "club-edit": { path: "/club/edit", changes: as("owner"), go: (page) => page.getByRole("button", { name: /^Who can join/ }).click() },
  "club-manage": { path: "/club/manage", height: 1900, changes: { ...as("owner"), ...asking } },
  "club-manage-light": { path: "/club/manage", height: 1900, light: true, changes: { ...as("admin"), ...asking } },
  "club-member": { path: "/club/manage", height: 1200, changes: { ...as("owner"), ...asking }, go: (page) => page.getByRole("button", { name: "Manage Amy Example" }).click() },
  "club-invite": { path: "/club/invite", changes: { ...as("owner"), ...asking, profiles: [...as("owner").profiles.slice(0, 3), { ...people[3], club_id: null, clubs: null }, { ...people[4], club_id: null, clubs: null }] } },
  squads: { path: "/club/squads", changes: as("owner") },
  squad: { path: `/club/squad?id=${ID(401)}`, changes: as("owner") },
  tour: { tour: true },
  "tour-3": { tour: true, light: true, go: async (page) => { for (let i = 0; i < 2; i += 1) { await page.getByRole("button", { name: "Next", exact: true }).last().click(); await page.waitForTimeout(500); } } },
  "tour-5": { tour: true, go: async (page) => { for (let i = 0; i < 4; i += 1) { await page.getByRole("button", { name: "Next", exact: true }).last().click(); await page.waitForTimeout(500); } } },
  settings: { path: "/settings", height: 2000 },
  "settings-owner": { path: "/settings", height: 2300, light: true, changes: as("owner", { side: "cox" }), rpc: { is_app_admin: true, club_verification_status: "pending" } },
  "edit-profile": { path: "/settings/profile", height: 1300 },
  "edit-profile-junior": { path: "/settings/profile", height: 1350, light: true, changes: { athlete_private: [{ user_id: ID(1), birth_date: "2010-02-01", weight_kg: 61.5, guardian_agrees_weight: false }] }, go: async (page) => { await page.getByLabel("Weekly target (km)").fill("900"); await page.getByLabel("Username").fill("Amy"); await page.waitForTimeout(800); } },
  visibility: { path: "/settings/visibility" },
  "your-bests": { path: "/settings/bests", changes: { declared_bests: [{ id: ID(980), user_id: ID(1), distance_m: 2000, time_ms: 425000, set_on: "2026-12-10" }] } },
  "club-name": { path: "/settings/club-name", changes: as("owner"), rpc: { club_name_is_free: false }, go: async (page) => { await page.getByLabel("Name").fill("Tideway Scullers"); await page.waitForTimeout(800); } },
  verification: { path: "/settings/verification", changes: as("owner") },
  verifications: { path: "/settings/verifications", rpc: { admin_club_verifications: [{ club_id: ID(101), club_name: "Riverside Rowing Club", location: "York", member_count: 14, requested_by_name: "Amy Example", requested_by_username: "amy.example", message: "We row from the city boathouse.", status: "pending", is_verified: false, created_at: "2026-12-20T10:00:00Z", decided_at: null }, { club_id: ID(100), club_name: "Example Boat Club", location: "Norwich", member_count: 48, requested_by_name: "Dan Demo", requested_by_username: "dan.demo", message: null, status: "approved", is_verified: true, created_at: "2026-11-01T10:00:00Z", decided_at: "2026-11-03T10:00:00Z" }] } },
  wrapped: { path: "/wrapped" },
  ...Object.fromEntries([2, 3, 4, 5, 6].map((n) => [`wrapped-${n}`, { path: "/wrapped", light: n === 4, go: async (page) => { await page.evaluate((at) => { const list = [...document.querySelectorAll("div")].find((d) => d.scrollWidth > d.clientWidth * 3); list.scrollLeft = list.clientWidth * at; }, n - 1); await page.waitForTimeout(600); } }])),
  "wrapped-dates": { path: "/wrapped", go: async (page) => { await page.getByRole("button", { name: /^Season:/ }).click(); await page.getByRole("radio", { name: "Your dates…" }).click(); } },
  "wrapped-empty": { path: "/wrapped", rpc: { season_wrapped: {} } },
  log: { path: "/log" },
  "log-light": { path: "/log", light: true },
  "log-help": { path: "/log", go: (page) => page.getByRole("button", { name: "Help" }).click() },
  "log-second": { path: "/log", go: async (page) => { await page.getByRole("tab", { name: "One at a time" }).click(); await page.getByRole("button", { name: "Take photo" }).click(); await page.waitForTimeout(1500); } },
  "review-unread": { path: "/log", height: 2300, go: (page) => choose(page, "IMG_0046.jpeg") },
  "review-manual": { path: "/log", height: 1700, go: (page) => page.getByRole("button", { name: "Enter session manually" }).click() },
  "review-reps": { path: "/log", height: 2600, before: reads(reps, []), go: (page) => choose(page, "IMG_0593.jpeg", "HR-0002.jpeg") },
  "review-light": { path: "/log", height: 2300, light: true, before: reads(twoK), go: (page) => choose(page, "IMG_0046.jpeg") },
  "review-posted": { path: "/log", before: reads(reps, []), go: async (page) => {
    page.on("request", (r) => r.method() !== "GET" && r.method() !== "OPTIONS" && console.log(r.method(), new URL(r.url()).pathname, (r.headers()["content-type"] ?? "").includes("json") ? r.postData() : ""));
    await choose(page, "IMG_0593.jpeg", "HR-0002.jpeg");
    await page.getByRole("button", { name: "Yes" }).first().click();
    await page.getByRole("button", { name: "Post session" }).click();
    await page.waitForTimeout(2500);
  } },
  "review-leave": { path: "/log", before: reads(twoK), go: async (page) => { await choose(page, "IMG_0046.jpeg"); await page.getByRole("button", { name: "Back" }).click(); } },
};
