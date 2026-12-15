// Which version of the coach web app this browser shows: the shared store (../../lib/versionStore) with the coach
// app's own keys, so switching /go never switches the coach app.
import { versionStore, type WebVersion } from "../../lib/versionStore";

export type CoachVersion = WebVersion;

const coach = versionStore("rp.coach.version", "rp.coach.version.tab");

export const readVersion = coach.read;
export const storeVersion = coach.store;
