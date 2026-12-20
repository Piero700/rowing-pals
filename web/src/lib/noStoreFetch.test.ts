import { afterEach, expect, test, vi } from "vitest";
import { noStoreFetch } from "./noStoreFetch";

afterEach(() => vi.unstubAllGlobals());

test("every database request asks the browser not to keep the answer", async () => {
  const seen = vi.fn(async () => new Response("[]"));
  vi.stubGlobal("fetch", seen);
  await noStoreFetch("https://example.supabase.co/rest/v1/profiles", { headers: { apikey: "k" } });
  expect(seen).toHaveBeenCalledWith("https://example.supabase.co/rest/v1/profiles", { headers: { apikey: "k" }, cache: "no-store" });
});

test("works with no options given", async () => {
  const seen = vi.fn(async () => new Response("[]"));
  vi.stubGlobal("fetch", seen);
  await noStoreFetch("https://example.supabase.co/auth/v1/user");
  expect(seen).toHaveBeenCalledWith("https://example.supabase.co/auth/v1/user", { cache: "no-store" });
});
