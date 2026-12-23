// Serves the web build with made-up data, so screens can be looked at without an account or a server.
// Used only for checking screens; nothing here is in the app.
import { readFileSync } from "node:fs";
import path from "node:path";

const dir = path.resolve(import.meta.dirname, "../..");
const samples = path.resolve(dir, "../docs/ocr-samples");
export const ID = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const ago = (hours) => new Date(Date.now() - hours * 3_600_000).toISOString();
export const people = ["Test Rower", "Amy Example", "Ben Sample", "Cat Placeholder", "Dan Demo"].map((display_name, i) => ({
  id: ID(i + 1), display_name, username: display_name.toLowerCase().replace(" ", "."), category: i % 2 ? "senior" : "novice", gender: i % 2 ? "F" : "M", club_id: ID(100), club_role: "member",
  is_coach: false, is_rower: true, side: "both", avatar_path: null, is_private: false, onboarded_at: ago(900), clubs: { id: ID(100), name: "Example Boat Club", is_verified: true },
}));
const piece = (id, values) => ({ id: ID(id), label: "main", position: 0, distance_m: 2000, time_ms: 422400, split_ms: 105600, rate: 31, monitor_photo_path: `${ID(1)}/m.jpg`, screen_photo_paths: null, is_lead: false, was_edited: false, is_interval: false, rep_times_ms: null, rep_distances_m: null, rep_rates: null, ...values });
const post = (id, who, hours, values) => ({
  id: ID(id), user_id: people[who].id, caption: null, workout_label: null, total_distance_m: 2000, total_time_ms: 422400, avg_split_ms: 105600, avg_rate: 31, photo_verified: true, logged_late: false, is_new_pb: false, is_private: false,
  session_date: ago(hours).slice(0, 10), zone: "AN", rpe: 9, posted_at: ago(hours), profiles: people[who], segments: [piece(id + 500, {})], session_photos: [], reactions: [], comments: [{ count: 0 }], ...values,
});
const reps = [105000, 104200, 105800, 103900, 106100, 105500, 104800, 102700];
export const posts = [
  post(201, 1, 2, { caption: "Finally under seven oh three. Legs gone.", workout_label: "2k test", is_new_pb: true, reactions: [{ kind: "fire", user_id: ID(3) }, { kind: "fire", user_id: ID(1) }, { kind: "clap", user_id: ID(4) }], comments: [{ count: 4 }], session_photos: [{ position: 0, path: "a/extra.jpg" }] }),
  post(202, 0, 26, { workout_label: "8 × 500m", total_distance_m: 8000, total_time_ms: 2100000, segments: [
    piece(711, { label: "warmup", distance_m: 2000, time_ms: 560000, split_ms: 140000, rate: 20 }),
    piece(712, { position: 1, distance_m: 4000, time_ms: reps.reduce((a, b) => a + b), split_ms: 104750, rate: 28, is_interval: true, rep_times_ms: reps, rep_distances_m: reps.map(() => 500), rep_rates: [28, 28, 29, 28, 28, 0, 30, 32], was_edited: true }),
    piece(713, { position: 2, label: "cooldown", distance_m: 2000, time_ms: 580000, split_ms: 145000, rate: 18 })] }),
  post(203, 2, 80, { photo_verified: false, logged_late: true, segments: [piece(721, { monitor_photo_path: null, distance_m: 12000, time_ms: 3000000, split_ms: 125000 })], total_distance_m: 12000, total_time_ms: 3000000, workout_label: "UT2" }),
];
const days = [0, 1, 2, 4, 5].map((n) => { const d = new Date(Date.now() - n * 86_400_000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; });

const offset = (n) => { const d = new Date(Date.now() + n * 86_400_000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const own = [["5k", 5000, 1_165_000], ["500m", 500, 98_300]].map(([distance_key, distance_m, time_ms]) => ({ user_id: ID(1), session_id: ID(202), distance_key, distance_m, time_ms, split_ms: time_ms, gender_at_time: "M", category_at_time: "novice", set_at: ago(900), profiles: people[0], segments: null }))
  .concat([[449_800, 330], [441_200, 214], [444_000, 170], [436_500, 96], [431_600, 12]].map(([time_ms, daysAgo], i) => ({ id: ID(970 + i), user_id: ID(1), session_id: ID(202), distance_key: "2k", distance_m: 2000, time_ms, split_ms: time_ms / 4, gender_at_time: "M", category_at_time: "novice", set_at: ago(daysAgo * 24), profiles: people[0], segments: null })));
/** This week's days, Monday first, however far through it today is. */
const at = (dayFromToday, hour, minute = 0) => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + dayFromToday, hour, minute).toISOString(); };
const practice = (id, day, hour, values = {}) => ({ id: ID(id), club_id: ID(100), series_id: ID(500), starts_at: at(day, hour), ends_at: at(day, hour + 2), title: null, place: "Boathouse", remind: true, cancelled: false, created_by: ID(5), kind: "practice", plan: [], rounds: 1, ...values });
const practices = [
  practice(601, -1, 6, { title: "Erg session" }), practice(602, 0, 23, { title: "Core", place: "Gym" }), practice(603, 1, 6, { title: "Water outing" }),
  practice(604, 1, 17, { title: "Weights", place: "Gym", kind: "weights", plan: [{ type: "exercise", name: "Back squat", sets: 4, reps: 6, unit: "reps", load: { kind: "percent", value: 70 }, note: "Slow on the way down." }, { type: "exercise", name: "Plank", sets: 3, reps: 45, unit: "seconds", load: { kind: "bodyweight" } }, { type: "erg", measure: "time", value: 1_200_000, rate: 20 }] }),
  practice(605, 3, 9, { title: "Long erg" }), practice(606, 6, 6), practice(607, 8, 6), practice(608, -3, 9),
];
const boat = (id, position, name, boat_type, who, colour = null) => ({ id: ID(id), session_id: ID(650), position, name, boat_type, rigging: "stroke", sides: null, saved_boat_id: null, sent_at: ago(4), last_sent_at: null, colour, session_boat_seats: who.map(([seat, person]) => ({ seat, user_id: ID(person) })) });
const answers = {
  my_practices: practices,
  my_workouts: (body) => body?.p_from === body?.p_to ? [{ id: ID(622), club_id: ID(100), title: "3 × 2000m", description: "Even splits. Last one is the fastest.", zone: "AT", test_key: null, created_by: ID(5), audience: "squads", workout_date: offset(0), pieces: [{ kind: "distance", value: 2000, reps: 3, rest_ms: 300_000, rate_min: 24, rate_max: 26, split_ms: 112_000 }], coach_workout_targets: [{ squad_id: ID(401), user_id: null }] }] : [{ id: ID(620), title: "3 × 20 min UT2", workout_date: at(3, 9).slice(0, 10), start_time: "09:00:00" }],
  my_boats: [{ id: ID(651), session_id: ID(650) }],
  my_notepad_scores: [[0, 106400, false], [1, 105900, false], [2, null, true], [3, 104700, false]].map(([piece_index, split_ms, sat_out]) => ({ workout_id: ID(621), title: "4 × 1000m", workout_date: offset(-1), pieces: [{ kind: "distance", value: 1000, reps: 4 }], test_key: null, erg: 4, piece_index, split_ms, sat_out, posted_avg_split_ms: null })),
  current_streak: [{ active_days: 6, rest_used_this_week: 1 }],
  season_wrapped: { metres: 412_350, sessions: 58, days: 49, time_ms: 101_880_000, longest_streak: 17, biggest_week: { start: offset(-40), metres: 61_200 }, busiest_month: { start: offset(-50), metres: 168_000 },
    pbs: [{ key: "500m", distance_m: 500, time_ms: 98_300, day: offset(-60) }, { key: "5k", distance_m: 5000, time_ms: 1_165_000, day: offset(-30) }, { key: "2k", distance_m: 2000, time_ms: 424_100, day: offset(-20) }], best_2k_ms: 424_100, best_2k_before_ms: 431_600,
    club_place: { place: 3, of: 24, group: "senior men" }, trained_with: [{ user_id: ID(3), name: people[2].display_name, sessions: 14 }, { user_id: ID(4), name: people[3].display_name, sessions: 1 }], challenges_done: ["100km in October"],
    zones: [{ zone: "UT2", time_ms: 61_000_000 }, { zone: "UT1", time_ms: 24_000_000 }, { zone: "AT", time_ms: 9_000_000 }, { zone: "TR", time_ms: 4_000_000 }], time_of_day: { morning: 31, afternoon: 8, evening: 19 } },
  my_events: [{ id: ID(630), club_id: ID(100), kind: "race", name: "Norwich Head", first_day: offset(4), last_day: offset(4), place: "River Yare", note: "Trailer loads on Friday at 16:00.", asks_availability: true }, { id: ID(631), club_id: ID(100), kind: "event", name: "Club dinner", first_day: offset(20), last_day: offset(20), place: "The Boathouse", note: null, asks_availability: true }],
  username_available: true, club_name_is_free: true, club_invite_code: "RIVER7K2", club_verification_status: "none", is_app_admin: false,
  challenge_standings: [[1, 64_000], [2, 101_400], [3, 88_250], [4, 12_000], [5, 0]].map(([who, metres]) => ({ user_id: ID(who), display_name: people[who - 1].display_name, metres, squad_ids: [] })),
  erg_event_board: [[2, 422400], [1, 431000]].map(([who, time_ms]) => ({ user_id: ID(who), display_name: people[who - 1].display_name, gender: "M", category: "senior", distance_m: 2000, time_ms, session_id: ID(201) })),
};
/** Rows for a table, before the filters in the address are applied. */
const tables = {
  profiles: people, sessions: posts, athlete_private: [{ user_id: ID(1), birth_date: "2004-02-01" }], follows: [[1, 2, "accepted"], [3, 1, "accepted"], [4, 1, "accepted"], [5, 1, "pending"]].map(([a, b, status]) => ({ follower_id: ID(a), followee_id: ID(b), status, created_at: ago(a) })), club_join_requests: [], blocks: [], club_tests: [], declared_bests: [],
  clubs: [{ id: ID(100), name: "Example Boat Club", location: "Norwich", description: "A made-up club on the River Yare, for novices and seniors.", focus: "University crew", join_policy: "open", is_verified: true, profiles: [{ count: 48 }] }, { id: ID(101), name: "Riverside Rowing Club", location: "York", join_policy: "approval", is_verified: false, profiles: [{ count: 1 }] }, { id: ID(102), name: "Tideway Scullers", location: null, join_policy: "invite", is_verified: false, profiles: [{ count: 12 }] }],
  session_tags: [{ session_id: ID(201), user_id: ID(3), profiles: people[2] }, { session_id: ID(201), user_id: ID(4), profiles: people[3] }],
  daily_totals: [...Array.from({ length: 80 }, (_, n) => n + 1).filter((n) => n % 7 !== 3 && n % 5 !== 0).map((n) => ({ user_id: ID(1), day: offset(-n), session_count: 1, ...Object.fromEntries(["ranked_erg_distance_m", "ranked_distance_m", "distance_m", "erg_distance_m"].map((key) => [key, 6000 + (n * 1371) % 9000])) })), ...days.map((day) => ({ user_id: ID(2), day, session_count: 1, ranked_erg_distance_m: 9240, ranked_distance_m: 9240, distance_m: 9240, erg_distance_m: 9240 })),
    ...[[1, 14_000], [3, 31_500], [4, 2000], [5, 12_345]].map(([who, m]) => ({ user_id: ID(who), day: days[0], session_count: 1, ranked_erg_distance_m: m, ranked_distance_m: m, distance_m: m, erg_distance_m: m }))],
  challenges: [
    { id: ID(301), club_id: ID(100), kind: "target", title: "100km in December", target_m: 100_000, squad_ids: [], starts_on: offset(-10), ends_on: offset(8) },
    { id: ID(302), club_id: ID(100), kind: "squads", title: "Squad battle", target_m: null, squad_ids: [ID(401), ID(402)], starts_on: offset(-3), ends_on: offset(4) },
    { id: ID(303), club_id: ID(100), kind: "club_total", title: "2,000km together", target_m: 2_000_000, squad_ids: [], starts_on: offset(-60), ends_on: offset(-20) }],
  squads: [{ id: ID(401), name: "Top squad", club_id: ID(100), squad_members: [{ user_id: ID(1) }, { user_id: ID(2) }] }, { id: ID(402), name: "Development", club_id: ID(100), squad_members: [{ user_id: ID(3) }, { user_id: ID(4) }, { user_id: ID(5) }] }],
  erg_events: [{ id: ID(311), club_id: ID(100), title: "Club 2k day", distance_m: 2000, duration_ms: null, starts_at: ago(3), ends_at: ago(-5) }],
  practices, club_events: [{ id: ID(630), club_id: ID(100), kind: "race", name: "Norwich Head", first_day: offset(4), last_day: offset(4), place: "River Yare", note: "Trailer loads on Friday at 16:00.", asks_availability: true, event_squads: [{ squad_id: ID(401) }] }],
  attendance_responses: [[601, "going", null], [603, "going", "I can bring the launch key"], [604, "cant", "Exam until 19:00"], [608, "going", null]].map(([p, answer, reason]) => ({ practice_id: ID(p), user_id: ID(1), answer, reason, checked_in_at: null })),
  event_responses: [], attendance_marks: [{ practice_id: ID(601), user_id: ID(1), mark: "present", set_by: ID(5), set_at: at(-1, 8) }, { practice_id: ID(608), user_id: ID(1), mark: "absent", set_by: ID(5), set_at: at(-3, 11) }], crew_requests: [{ id: ID(640), practice_id: ID(603), boat_type: "8+", asked_at: ago(3) }],
  water_sessions: [{ id: ID(650), club_id: ID(100), practice_id: ID(603), event_id: null, title: "Morning outing", starts_at: at(1, 6), ends_at: at(1, 8), meet_at: "the boathouse, 05:45", plan: "Two laps of steady state, then 3 × 500m at race rate.", created_by: ID(5) }],
  session_boats: [boat(651, 0, "M1 four", "4+", [[0, 5], [1, 2], [2, 3], [3, 4], [4, 1]], "#F76B15"), boat(652, 1, "Novice eight", "8+", [[0, 2], [1, 3], [2, 4], [3, 5], [8, 2]]), boat(653, 2, "Double", "2x", [[1, 3], [2, 4]], "#0090FF")],
  reactions: posts.flatMap((p) => p.reactions.map((r) => ({ ...r, session_id: p.id }))),
  comments: ["Huge.", "That last 500 though", "See you at the 5k then", "Coffee is on you"].map((body, i) => ({ id: ID(800 + i), session_id: ID(201), user_id: ID(i + 1), body, created_at: ago(1.9 - i * 0.4), profiles: people[i] })),
  test_results: [[2, 422400, 201], [3, 418000, 0], [2, 431000, 0], [5, 425000, 0]].map(([who, time_ms, s]) => ({ user_id: ID(who), session_id: ID(s), distance_key: "2k", distance_m: 2000, time_ms, gender_at_time: "M", category_at_time: "novice", distance: 0, split_ms: time_ms / 4, set_at: ago(who * 40), profiles: people[who - 1], segments: { was_edited: who === 3 } })).concat(own),
  club_terms: [{ id: ID(950), club_id: ID(100), name: "Autumn", starts_on: offset(-100), ends_on: offset(-6) }, { id: ID(951), club_id: ID(100), name: "Spring 2026", starts_on: offset(-340), ends_on: offset(-240) }],
  announcements: [{ id: ID(901), club_id: ID(100), heading: "Boathouse shut on Saturday", message: "The river board is up. Land training at 9:00 in the gym instead.", expires_at: ago(-40), created_at: ago(5), created_by: ID(5) }],
};
const matches = (row, key, test) => {
  if (!(key in row)) return true;
  const value = String(row[key]);
  if (test.startsWith("eq.")) return value === test.slice(3);
  if (test.startsWith("neq.")) return value !== test.slice(4);
  if (test.startsWith("in.(")) return test.slice(4, -1).replaceAll('"', "").split(",").includes(value);
  if (test.startsWith("ilike.")) return value.toLowerCase().includes(test.slice(6).replace(/%/g, "").toLowerCase());
  return true;
};
const user = { id: ID(1), aud: "authenticated", role: "authenticated", email: "test@example.com", app_metadata: {}, user_metadata: {}, created_at: ago(999) };
const session = { access_token: `x.${Buffer.from(JSON.stringify({ sub: user.id, exp: 4e9 })).toString("base64url")}.x`, refresh_token: "r", token_type: "bearer", expires_in: 1e8, expires_at: 4e9, user };

/** Answers every request the app makes to its server. `changes` replaces tables, for empty and first-time screens. */
export async function mock(page, { signedIn = true, changes = {}, rpc = {} } = {}) {
  const rows = { ...tables, ...changes };
  if (signedIn) await page.addInitScript((value) => localStorage.setItem("sb-preview-auth-token", JSON.stringify(value)), session);
  const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "access-control-expose-headers": "*" };
  await page.route("https://preview.invalid/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const json = (body, status = 200, more = {}) => route.fulfill({ status, headers: { ...headers, ...more }, contentType: "application/json", body: JSON.stringify(body) });
    if (request.method() === "OPTIONS") return route.fulfill({ status: 200, headers });
    if (url.pathname.includes("/object/sign/") && request.method() === "POST") {
      const { paths } = request.postDataJSON();
      return json(paths.map((p) => ({ path: p, error: null, signedURL: `/object/sign/photo/${url.pathname.split("/").at(-1)}/${p}?token=t` })));
    }
    if (url.pathname.includes("/object/sign/photo/")) return route.fulfill({ headers, contentType: "image/jpeg", body: readFileSync(path.join(samples, url.pathname.includes("/selfies/") ? "HR-0002.jpeg" : url.pathname.includes("extra") ? "IMG_0593.jpeg" : "IMG_0046.jpeg")) });
    if (url.pathname.includes("/storage/v1/object/") && request.method() !== "GET") return json({ Id: ID(998), Key: url.pathname });
    if (url.pathname.includes("/auth/v1/token")) return json(session);
    if (url.pathname.includes("/auth/v1/user")) return json(user);
    if (url.pathname.includes("/rpc/")) {
      const answer = { ...answers, ...rpc }[url.pathname.split("/").at(-1)] ?? [];
      return json(typeof answer === "function" ? answer(request.postDataJSON()) : answer);
    }
    const table = url.pathname.split("/").at(-1);
    const one = (request.headers().accept ?? "").includes("vnd.pgrst.object");
    if (request.method() === "POST") {
      const body = request.postDataJSON();
      return json({ id: ID(999), created_at: new Date().toISOString(), profiles: people[0], ...body }, 201);
    }
    const reserved = new Set(["select", "order", "limit", "offset", "or"]);
    let found = rows[table] ?? [];
    for (const [key, test] of url.searchParams) if (!reserved.has(key)) found = found.filter((row) => matches(row, key, test));
    if (table === "test_results") found = [...found].sort((a) => (a.session_id === ID(201) ? -1 : 1));
    if (one) return found[0] ? json(found[0]) : json({ code: "PGRST116", details: "The result contains 0 rows", message: "none" }, 406);
    return json(found, 200, { "content-range": `0-${found.length}/${found.length}` });
  });
}
